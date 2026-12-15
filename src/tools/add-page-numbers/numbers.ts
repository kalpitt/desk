// Add page numbers: draws each number as real, selectable text in an embedded font, placed by the page as it is
// shown (its crop box and its rotation), so the number sits at the bottom of the page people see.
// Latin letters and digits use IBM Plex Sans; Hindi (Devanagari) digits use Noto Sans Devanagari. Both are OFL
// and only the letters used are embedded.
import { degrees, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit/core';
import { TTFFont } from 'fontkit/formats/TTFFont';
import { seenRect } from '../crop-pdf/crop.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { woffToSfnt } from './woff.ts';

export type Position = 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left';
export type Format = 'number' | 'of-total' | 'page-of-total';
export type Digits = 'latin' | 'devanagari';

export interface NumberOptions {
  position: Position;
  format: Format;
  digits: Digits;
  /** The number on the first numbered page. */
  start: number;
  /** Leave the first page (a cover) without a number; numbering starts on page 2. */
  skipFirst: boolean;
  /** Text size in points on an A4 page; smaller pages get smaller text. */
  size: number;
}

/** The two fonts as WOFF files. */
export interface FontFiles {
  latin: Uint8Array;
  devanagari: Uint8Array;
}

export const MAX_START = 1_000_000;

// Only the TrueType reader (fonts are unpacked from WOFF in woff.ts), and no text shapers: digits and Latin letters need none.
fontkit.registerFormat(TTFFont);

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

export function toDigits(n: number, digits: Digits): string {
  const s = String(n);
  return digits === 'latin' ? s : s.replace(/[0-9]/g, (d) => DEVANAGARI_DIGITS[Number(d)] as string);
}

/** The text of one page number: "3", "3 / 10" or "Page 3 of 10". */
export function label(n: number, last: number, format: Format, digits: Digits): string {
  const a = toDigits(n, digits);
  const b = toDigits(last, digits);
  return format === 'number' ? a : format === 'of-total' ? `${a} / ${b}` : `Page ${a} of ${b}`;
}

/** Splits a label into runs for each font: Devanagari digits, and everything else. */
export function runs(text: string): { text: string; devanagari: boolean }[] {
  const out: { text: string; devanagari: boolean }[] = [];
  for (const m of text.matchAll(/[०-९]+|[^०-९]+/g)) out.push({ text: m[0], devanagari: /[०-९]/.test(m[0]) });
  return out;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where to start drawing text of `width` so it lands at `position` on the page as shown, and the angle to draw
 * it at. The viewer turns the page clockwise by `rotation`; a point (u, v) on the shown page comes from (x, y).
 */
export function place(box: Box, rotation: number, position: Position, width: number, size: number): { x: number; y: number; angle: number } {
  const turned = rotation === 90 || rotation === 270;
  const W = turned ? box.height : box.width;
  const H = turned ? box.width : box.height;
  const margin = Math.min(28, 0.06 * Math.min(W, H));
  const [vertical, horizontal] = position.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right'];
  const u = horizontal === 'left' ? margin : horizontal === 'right' ? W - margin - width : (W - width) / 2;
  const v = vertical === 'bottom' ? margin : H - margin - size * 0.75;
  const { x, y, width: w, height: h } = box;
  switch (rotation) {
    case 90:
      return { x: x + w - v, y: y + u, angle: 90 };
    case 180:
      return { x: x + w - u, y: y + h - v, angle: 180 };
    case 270:
      return { x: x + v, y: y + h - u, angle: 270 };
    default:
      return { x: x + u, y: y + v, angle: 0 };
  }
}

function normalRotation(page: PDFPage): number {
  return (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;
}

export async function addPageNumbers(
  file: MergeInput,
  fileIndex: number,
  opts: NumberOptions,
  fonts: () => Promise<FontFiles>,
  onPage?: (done: number, total: number) => void,
): Promise<{ bytes: Uint8Array; numbered: number }> {
  const doc = await openPdf(file, fileIndex);
  const pages = doc.getPages();
  const first = opts.skipFirst ? 1 : 0;
  // A one-page PDF with its first page skipped: nothing to number, so the file comes back as it was.
  if (pages.length <= first) return { bytes: new Uint8Array(file.bytes), numbered: 0 };
  const start = Math.min(MAX_START, Math.max(0, Math.round(opts.start)));
  const last = start + pages.length - first - 1;

  const files = await fonts();
  doc.registerFontkit(fontkit);
  const latin = await doc.embedFont(woffToSfnt(files.latin), { subset: true });
  const devanagari = opts.digits === 'devanagari' ? await doc.embedFont(woffToSfnt(files.devanagari), { subset: true }) : latin;
  const fontFor = (devanagariRun: boolean): PDFFont => (devanagariRun ? devanagari : latin);

  for (let i = first; i < pages.length; i++) {
    const page = pages[i]!;
    const box = seenRect(page);
    const size = Math.max(4, Math.min(opts.size, (opts.size * Math.min(box.width, box.height)) / 595));
    const parts = runs(label(start + i - first, last, opts.format, opts.digits));
    const widths = parts.map((r) => fontFor(r.devanagari).widthOfTextAtSize(r.text, size));
    const total = widths.reduce((a, b) => a + b, 0);
    const at = place(box, normalRotation(page), opts.position, total, size);
    const rad = (at.angle * Math.PI) / 180;
    let along = 0;
    parts.forEach((r, k) => {
      page.drawText(r.text, {
        x: at.x + along * Math.cos(rad),
        y: at.y + along * Math.sin(rad),
        size,
        font: fontFor(r.devanagari),
        color: rgb(0, 0, 0),
        rotate: degrees(at.angle),
      });
      along += widths[k] as number;
    });
    onPage?.(i + 1, pages.length);
  }
  return { bytes: await doc.save({ useObjectStreams: true }), numbered: pages.length - first };
}
