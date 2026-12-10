// Annotate PDF: adds text, white boxes, boxes and lines on top of pages. Nothing already on a page is edited or
// removed: a white box only covers what is under it, which stays in the file.
// Text in Latin letters, digits and ₹ is real, selectable text in IBM Plex Sans (₹ and Hindi digits from Noto Sans
// Devanagari), with only the letters used embedded. Text that needs joining (Hindi words) or letters neither font has
// is drawn by the browser as a picture of the text, because pdf-lib has no shaper for those scripts.
import { degrees, rgb, type PDFDocument, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit/core';
import { TTFFont } from 'fontkit/formats/TTFFont';
import { ToolError } from '../../shell/errors.ts';
import { A4_SHORT, LINE_POINTS, MARK_RGB, TEXT_POINTS, type Mark } from '../../shell/marks.ts';
import type { FontFiles } from '../add-page-numbers/numbers.ts';
import { woffToSfnt } from '../add-page-numbers/woff.ts';
import { areaToBox, seenPoint, toBox, visibleBox, type PdfBox } from '../crop-pdf/crop.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { placement } from '../sign-pdf/sign.ts';

fontkit.registerFormat(TTFFont);

/** Line height as a share of the text size, the same as the editor's. */
export const LINE_HEIGHT = 1.3;

/** A picture of some text, made by the browser (see picture.ts): PNG bytes and its size in pixels. */
export interface TextPicture {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** Draws `text` wrapped to `widthPt` points at `sizePt` points, `pxPerPt` pixels a point, in the colour given as hex. */
export type DrawText = (text: string, sizePt: number, widthPt: number, pxPerPt: number, hex: string) => Promise<TextPicture>;

/** Splits text into characters as people see them (a Hindi letter with its vowel sign stays whole). */
function graphemes(s: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);
  return [...s];
}

/**
 * Wraps text into lines no wider than `max`, measured with `measure`. Breaks at spaces; a word wider than a whole line
 * is broken between characters. Line breaks in the text are kept. Every line keeps at least one character.
 */
export function wrapText(text: string, max: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(?<= )/)) {
      if (line === '' || measure(line + word.trimEnd()) <= max) line += word;
      else {
        lines.push(line.trimEnd());
        line = word;
      }
      // A word wider than a whole line: break it between characters, and go on with its last piece.
      while (measure(line.trimEnd()) > max) {
        const chars = graphemes(line.trimEnd());
        if (chars.length < 2) break;
        let n = 1;
        while (n < chars.length - 1 && measure(chars.slice(0, n + 1).join('')) <= max) n++;
        lines.push(chars.slice(0, n).join(''));
        line = chars.slice(n).join('') + (line.endsWith(' ') ? ' ' : '');
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

/** True for characters that need a shaper to look right: Devanagari letters and signs (digits, ₹ and dandas do not). */
export function needsShaping(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return (c >= 0x0900 && c <= 0x0963) || (c >= 0x0970 && c <= 0x097f) || (c >= 0xa8e0 && c <= 0xa8ff) || c === 0x200c || c === 0x200d;
}

/**
 * The runs of text for each font (Plex first, Noto Sans Devanagari for what Plex lacks), or null when the text must be
 * a picture: it needs shaping, or neither font has one of its characters.
 */
export function fontRuns(text: string, latin: ReadonlySet<number>, devanagari: ReadonlySet<number>): { text: string; font: 'latin' | 'devanagari' }[] | null {
  const runs: { text: string; font: 'latin' | 'devanagari' }[] = [];
  for (const ch of text) {
    if (needsShaping(ch)) return null;
    const c = ch.codePointAt(0)!;
    const font = latin.has(c) ? 'latin' : devanagari.has(c) ? 'devanagari' : null;
    if (!font) return null;
    const last = runs[runs.length - 1];
    if (last && last.font === font) last.text += ch;
    else runs.push({ text: ch, font });
  }
  return runs;
}

export interface Seen {
  box: PdfBox;
  rotate: number;
  /** The page's width and height as seen, in points. */
  width: number;
  height: number;
}

export function seenOf(page: PDFPage): Seen {
  const box = visibleBox(toBox(page.getMediaBox()), toBox(page.getCropBox()));
  const rotate = (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;
  const turned = rotate === 90 || rotate === 270;
  return { box, rotate, width: turned ? box.y1 - box.y0 : box.x1 - box.x0, height: turned ? box.x1 - box.x0 : box.y1 - box.y0 };
}

export interface AnnotateResult {
  bytes: Uint8Array;
  /** Text marks drawn as pictures of the text (Hindi words and other scripts), which cannot be selected. */
  pictures: number;
}

export async function annotatePdf(
  file: MergeInput,
  marks: readonly Mark[],
  fonts: () => Promise<FontFiles>,
  drawText: DrawText,
  onMark?: (done: number, total: number) => void,
): Promise<AnnotateResult> {
  if (marks.length === 0) throw new ToolError('no-marks');
  const doc: PDFDocument = await openPdf(file, 0);
  const pages = doc.getPages();
  if (marks.some((m) => m.page > pages.length)) throw new ToolError('bad-pages', 0);

  let latin: PDFFont | undefined;
  let devanagari: PDFFont | undefined;
  let latinSet: Set<number> = new Set();
  let devanagariSet: Set<number> = new Set();
  if (marks.some((m) => m.kind === 'text')) {
    const files = await fonts();
    doc.registerFontkit(fontkit);
    latin = await doc.embedFont(woffToSfnt(files.latin), { subset: true });
    devanagari = await doc.embedFont(woffToSfnt(files.devanagari), { subset: true });
    latinSet = new Set(latin.getCharacterSet());
    devanagariSet = new Set(devanagari.getCharacterSet());
  }

  let pictures = 0;
  for (const [k, m] of marks.entries()) {
    const page = pages[m.page - 1]!;
    const seen = seenOf(page);
    const unit = Math.min(seen.width, seen.height) / A4_SHORT;
    const [r, g, b] = MARK_RGB[m.color];
    const colour = rgb(r, g, b);
    if (m.kind === 'white' || m.kind === 'box') {
      const box = areaToBox({ x: m.x, y: m.y, w: m.w, h: m.h }, seen.box, seen.rotate);
      if (m.kind === 'white') {
        page.drawRectangle({ x: box.x0, y: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0, color: rgb(1, 1, 1) });
      } else {
        // pdf-lib centres the outline on the edge; move it in so it sits inside the box, as the editor shows it.
        const t = Math.min(LINE_POINTS[m.size] * unit, (box.x1 - box.x0) / 2, (box.y1 - box.y0) / 2);
        page.drawRectangle({ x: box.x0 + t / 2, y: box.y0 + t / 2, width: box.x1 - box.x0 - t, height: box.y1 - box.y0 - t, borderColor: colour, borderWidth: t });
      }
    } else if (m.kind === 'line') {
      const [x1, y1] = seenPoint(m.x, m.y, seen.box, seen.rotate);
      const [x2, y2] = seenPoint(m.x + m.w, m.y + m.h, seen.box, seen.rotate);
      page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: LINE_POINTS[m.size] * unit, color: colour, lineCap: 1 });
    } else {
      const size = TEXT_POINTS[m.size] * unit;
      const widthPt = m.w * seen.width;
      const runs = fontRuns(m.text.replace(/\n/g, ''), latinSet, devanagariSet);
      if (runs && latin && devanagari) {
        drawRealText(page, seen, m, size, widthPt, colour, latin, devanagari, latinSet);
      } else {
        await drawPictureText(doc, page, seen, m, size, widthPt, drawText);
        pictures++;
      }
    }
    onMark?.(k + 1, marks.length);
  }
  return { bytes: await doc.save({ useObjectStreams: true }), pictures };
}

function drawRealText(
  page: PDFPage,
  seen: Seen,
  m: Mark,
  size: number,
  widthPt: number,
  colour: ReturnType<typeof rgb>,
  latin: PDFFont,
  devanagari: PDFFont,
  latinSet: ReadonlySet<number>,
): void {
  const split = (s: string) => {
    const out: { text: string; font: PDFFont }[] = [];
    for (const ch of s) {
      const font = latinSet.has(ch.codePointAt(0)!) ? latin : devanagari;
      const last = out[out.length - 1];
      if (last && last.font === font) last.text += ch;
      else out.push({ text: ch, font });
    }
    return out;
  };
  const measure = (s: string) => split(s).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, size), 0);
  const lines = wrapText(m.text, widthPt, measure);
  const lineHeight = size * LINE_HEIGHT;
  // Where the first baseline sits under the top of the box: the same as a browser lays out one line of this height.
  const full = latin.heightAtSize(size);
  const ascent = latin.heightAtSize(size, { descender: false });
  const first = (lineHeight - full) / 2 + ascent;
  lines.forEach((line, n) => {
    const v = m.y + (first + n * lineHeight) / seen.height;
    let along = 0;
    for (const r of split(line)) {
      const [x, y] = seenPoint(m.x + along / seen.width, v, seen.box, seen.rotate);
      page.drawText(r.text, { x, y, size, font: r.font, color: colour, rotate: degrees(seen.rotate) });
      along += r.font.widthOfTextAtSize(r.text, size);
    }
  });
}

/** Pixels a point for a picture of text: about 300 dots an inch, less for very wide boxes. */
export function pictureScale(widthPt: number): number {
  return Math.max(0.5, Math.min(4, 4_000 / Math.max(1, widthPt)));
}

async function drawPictureText(doc: PDFDocument, page: PDFPage, seen: Seen, m: Mark, size: number, widthPt: number, drawText: DrawText): Promise<void> {
  const [r, g, b] = MARK_RGB[m.color];
  const hex = `#${[r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
  const pxPerPt = pictureScale(widthPt);
  const pic = await drawText(m.text, size, widthPt, pxPerPt, hex);
  if (pic.width < 1 || pic.height < 1) return;
  const image = await doc.embedPng(pic.bytes);
  const w = pic.width / pxPerPt / seen.width;
  const h = pic.height / pxPerPt / seen.height;
  // Not cut at the page's edge: text running off the page is cut off there by the viewer, as real text would be.
  const where = placement(areaToBox({ x: m.x, y: m.y, w, h }, seen.box, seen.rotate), seen.rotate);
  page.drawImage(image, { x: where.x, y: where.y, width: where.width, height: where.height, rotate: degrees(where.rotate) });
}
