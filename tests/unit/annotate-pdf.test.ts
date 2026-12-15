// Annotate PDF: real outcomes, read back with pdf.js (not the library that wrote the file). Typed text is real,
// selectable text where the box was put, upright on turned pages; ₹ survives; Hindi words become a picture; a white box
// covers but does not remove what is under it. Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { dragHandle, marksValue, MAX_MARK_TEXT, MAX_MARKS, moveMark, newMark, parseMarks, type Mark } from '../../src/shell/marks.ts';
import { annotatePdf, fontRuns, wrapText, type DrawText } from '../../src/tools/annotate-pdf/annotate.ts';
import { MAX_PICTURE_PIXELS, pictureShrink } from '../../src/tools/annotate-pdf/picture.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';

const fonts = async () => ({
  latin: new Uint8Array(readFileSync('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff')),
  devanagari: new Uint8Array(readFileSync('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff')),
});

/** Stands in for the browser's picture of text: a plain picture of the asked width, and a note of what was asked. */
function pictureStub() {
  const asked: string[] = [];
  const draw: DrawText = async (text, _size, widthPt, pxPerPt) => {
    asked.push(text);
    const width = Math.ceil(widthPt * pxPerPt);
    return { bytes: new Uint8Array(storedPng(photo(width, 40))), width, height: 40 };
  };
  return { asked, draw };
}

async function makeDoc(rotate = 0, pages = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([300, 400]);
    page.setMediaBox(10, 20, 300, 400);
    page.drawText(`Secret ${i + 1}`, { x: 30, y: 380, size: 12, font });
    page.setRotation(degrees(rotate));
  }
  return doc.save();
}

const mark = (m: Partial<Mark>): Mark => ({ page: 1, kind: 'text', x: 0.2, y: 0.3, w: 0.6, h: 0.05, text: 'Hello', size: 'm', color: 'black', ...m });
const run = (bytes: Uint8Array, marks: Mark[], draw = pictureStub().draw) => annotatePdf({ name: 'doc.pdf', bytes }, marks, fonts, draw);

interface Read {
  width: number;
  height: number;
  /** Text items: where each starts on the page as seen (points from the top left), and whether it reads upright. */
  items: { str: string; x: number; y: number; upright: boolean }[];
  images: number;
  /** Fill colours set before a fill, as 0 to 255 values. */
  fills: string[];
  paths: number;
}

async function read(bytes: Uint8Array, pageNumber = 1): Promise<Read> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const page = await (await task.promise).getPage(pageNumber);
    const vp = page.getViewport({ scale: 1 });
    const items: Read['items'] = [];
    for (const it of (await page.getTextContent()).items) {
      if (!('str' in it) || it.str.trim() === '') continue;
      const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]) as [number, number];
      // Where a point one unit along the text lands: to the right on screen when the text reads upright.
      const [x2, y2] = vp.convertToViewportPoint(it.transform[4] + it.transform[0], it.transform[5] + it.transform[1]) as [number, number];
      items.push({ str: it.str, x, y, upright: x2 > x && Math.abs(y2 - y) < 1e-6 });
    }
    const ops = await page.getOperatorList();
    const fills: string[] = [];
    let paths = 0;
    ops.fnArray.forEach((fn, i) => {
      if (fn === OPS.setFillRGBColor) fills.push(String(ops.argsArray[i]));
      if (fn === OPS.constructPath) paths++;
    });
    return { width: vp.width, height: vp.height, items, images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length, fills, paths };
  } finally {
    await task.destroy();
  }
}

describe('reading marks from the option', () => {
  it('keeps good marks, cleans the rest and leaves out what cannot be used', () => {
    const value = JSON.stringify([
      mark({ x: -1, y: 2, text: 'Clamped' }),
      mark({ kind: 'box', x: 0.9, w: 0.5, h: 0.2, size: 'huge' as never, color: 'green' as never }),
      mark({ kind: 'line', x: 0.5, y: 0.5, w: 0.9, h: -0.9 }),
      mark({ text: '   ' }),
      mark({ kind: 'white', h: 0 }),
      mark({ kind: 'line', w: 0, h: 0 }),
      mark({ kind: 'circle' as never }),
      mark({ page: 0 }),
      mark({ page: 1.5 }),
      { ...mark({}), x: 'left' },
      null,
      'text',
    ]);
    const marks = parseMarks(value);
    expect(marks).toHaveLength(3);
    expect(marks[0]).toMatchObject({ x: 0, y: 1, text: 'Clamped' });
    expect(marks[1]).toMatchObject({ kind: 'box', x: 0.9, size: 'm', color: 'black' });
    expect(marks[1]!.w).toBeCloseTo(0.1);
    // A line's far end is kept on the page.
    expect(marks[2]).toMatchObject({ kind: 'line', x: 0.5, y: 0.5, w: 0.5, h: -0.5 });
  });

  it('caps the number of marks and the length of text, and gives nothing for anything but a JSON list', () => {
    expect(parseMarks(JSON.stringify(Array.from({ length: MAX_MARKS + 50 }, () => mark({}))))).toHaveLength(MAX_MARKS);
    expect(parseMarks(JSON.stringify([mark({ text: 'a'.repeat(MAX_MARK_TEXT + 10) })]))[0]!.text).toHaveLength(MAX_MARK_TEXT);
    expect(parseMarks(JSON.stringify([mark({ text: 'a\r\nb\rc' })]))[0]!.text).toBe('a\nb\nc');
    for (const bad of ['', '{', '{"page":1}', '42', 'null', 7, null, undefined]) expect(parseMarks(bad)).toEqual([]);
  });

  it('round-trips through the value the editor writes', () => {
    const marks = [mark({}), mark({ kind: 'line', x: 0.123456789, w: -0.1 })];
    const back = parseMarks(marksValue(marks));
    expect(back[0]).toEqual(marks[0]);
    expect(back[1]!.x).toBeCloseTo(0.12346, 5);
    expect(marksValue([])).toBe('');
  });
});

describe('moving and resizing marks in the editor', () => {
  it('keeps every part of a mark on the page', () => {
    const box = newMark('box', 1, 0, 'm', 'red');
    expect(moveMark(box, 5, 5)).toMatchObject({ x: 1 - box.w, y: 1 - box.h });
    expect(moveMark(box, -5, -5)).toMatchObject({ x: 0, y: 0 });
    const line = mark({ kind: 'line', x: 0.5, y: 0.5, w: -0.3, h: 0.2 });
    const moved = moveMark(line, -1, 1);
    expect(moved.x + moved.w).toBeCloseTo(0);
    expect(moved.y + moved.h).toBeCloseTo(1);
  });

  it('drags corners with the opposite corner fixed, and line ends one at a time', () => {
    const box = mark({ kind: 'box', x: 0.2, y: 0.2, w: 0.4, h: 0.4 });
    const nw = dragHandle(box, 'nw', 0.1, 0.9);
    expect(nw.x).toBeCloseTo(0.1);
    expect(nw.x + nw.w).toBeCloseTo(0.6);
    // Dragged past the opposite edge: the box keeps a small size instead of turning inside out.
    expect(nw.y + nw.h).toBeCloseTo(0.6);
    expect(nw.h).toBeCloseTo(0.01);
    const line = mark({ kind: 'line', x: 0.1, y: 0.1, w: 0.2, h: 0 });
    expect(dragHandle(line, 'b', 2, 0.5)).toMatchObject({ x: 0.1, y: 0.1, w: 0.9, h: 0.4 });
    const a = dragHandle(line, 'a', 0.3, 0.3);
    expect([a.x, a.y, a.x + a.w, a.y + a.h].map((n) => Math.round(n * 100) / 100)).toEqual([0.3, 0.3, 0.3, 0.1]);
    // Text keeps its own height: only its width changes.
    expect(dragHandle(mark({}), 'se', 0.9, 0.9).h).toBe(0.05);
  });

  it('lays new marks out a little apart, and a white box is never coloured', () => {
    expect(newMark('text', 2, 1, 'l', 'blue')).toMatchObject({ page: 2, size: 'l', color: 'blue' });
    expect(newMark('text', 1, 1, 'm', 'black').y).toBeGreaterThan(newMark('text', 1, 0, 'm', 'black').y);
    expect(newMark('white', 1, 0, 'm', 'red').color).toBe('black');
  });
});

describe('laying out text', () => {
  const measure = (s: string) => s.length;
  it('breaks at spaces, keeps line breaks and breaks a word longer than a line', () => {
    expect(wrapText('one two three four', 9, measure)).toEqual(['one two', 'three', 'four']);
    expect(wrapText('a\n\nb', 9, measure)).toEqual(['a', '', 'b']);
    expect(wrapText('abcdefghijkl', 5, measure)).toEqual(['abcde', 'fghij', 'kl']);
    expect(wrapText('ab cdefghijkl mn op', 5, measure)).toEqual(['ab', 'cdefg', 'hijkl', 'mn op']);
    // A Hindi letter with its vowel sign is never split.
    expect(wrapText('कि', 1, measure)).toEqual(['कि']);
  });

  it('picks the font for each run, or a picture for text that needs joined letters', () => {
    const latin = new Set([...'Total 50'].map((c) => c.codePointAt(0)!));
    const deva = new Set([...'₹०१'].map((c) => c.codePointAt(0)!));
    expect(fontRuns('Total ₹50', latin, deva)).toEqual([
      { text: 'Total ', font: 'latin' },
      { text: '₹', font: 'devanagari' },
      { text: '50', font: 'latin' },
    ]);
    expect(fontRuns('०१', latin, deva)).toEqual([{ text: '०१', font: 'devanagari' }]);
    expect(fontRuns('कुल', latin, deva)).toBeNull();
    expect(fontRuns('Total 👍', latin, deva)).toBeNull();
  });
});

describe('adding marks to a PDF', () => {
  it('writes typed text as real text at the box, upright on every turn of the page, with ₹ kept', async () => {
    for (const rotate of [0, 90, 180, 270]) {
      const out = await run(await makeDoc(rotate), [mark({ x: 0.25, y: 0.3, text: 'Total ₹500 paid' })]);
      expect(out.pictures).toBe(0);
      const r = await read(out.bytes);
      const added = r.items.filter((i) => !i.str.startsWith('Secret'));
      // pdf.js gives the spaces as items of their own, which read() leaves out.
      expect(added.map((i) => i.str).join('').replace(/ /g, '')).toBe('Total₹500paid');
      const first = added[0]!;
      expect(first.upright, `upright at ${rotate}`).toBe(true);
      expect(first.x).toBeCloseTo(0.25 * r.width, 0);
      // The first baseline sits inside the first line under the top of the box (14 points on A4, scaled to this page).
      const size = (14 * Math.min(r.width, r.height)) / 595;
      expect(first.y).toBeGreaterThan(0.3 * r.height);
      expect(first.y).toBeLessThan(0.3 * r.height + size * 1.3);
      // The page's own text is still there.
      expect(r.items.some((i) => i.str === 'Secret 1')).toBe(true);
    }
  });

  it('wraps long text inside the box width', async () => {
    const out = await run(await makeDoc(), [mark({ x: 0.1, w: 0.25, text: 'one two three four five six seven eight nine ten eleven twelve' })]);
    const r = await read(out.bytes);
    const lines = new Set(r.items.filter((i) => !i.str.startsWith('Secret')).map((i) => Math.round(i.y)));
    expect(lines.size).toBeGreaterThan(2);
    for (const i of r.items.filter((it) => !it.str.startsWith('Secret'))) expect(i.x).toBeCloseTo(0.1 * r.width, 0);
  });

  it('draws Hindi words as a picture of the text', async () => {
    const stub = pictureStub();
    const out = await run(await makeDoc(), [mark({ text: 'कुल ₹500' }), mark({ y: 0.6, text: 'Plain' })], stub.draw);
    expect(out.pictures).toBe(1);
    expect(stub.asked).toEqual(['कुल ₹500']);
    const r = await read(out.bytes);
    expect(r.images).toBe(1);
    expect(r.items.map((i) => i.str).join('|')).toContain('Plain');
  });

  it('covers with a white box without removing what is under it, and draws boxes and lines', async () => {
    const out = await run(await makeDoc(), [
      mark({ kind: 'white', x: 0, y: 0, w: 0.6, h: 0.15 }),
      mark({ kind: 'box', color: 'red', y: 0.5, h: 0.2 }),
      mark({ kind: 'line', color: 'blue', y: 0.8, w: 0.5, h: 0 }),
    ]);
    const r = await read(out.bytes);
    // White box: a white fill. The covered words are still in the file (the page text says so to users).
    expect(r.fills).toContain('#ffffff');
    expect(r.items.some((i) => i.str === 'Secret 1')).toBe(true);
    expect(r.paths).toBeGreaterThanOrEqual(3);
    expect(r.images).toBe(0);
  });

  it('marks only the pages named, and checks the page numbers', async () => {
    const out = await run(await makeDoc(0, 3), [mark({ page: 2, text: 'Second' })]);
    expect((await read(out.bytes, 1)).items.map((i) => i.str)).toEqual(['Secret 1']);
    expect((await read(out.bytes, 2)).items.map((i) => i.str)).toContain('Second');
    await expect(run(await makeDoc(0, 2), [mark({ page: 3 })])).rejects.toMatchObject({ code: 'bad-pages' });
    await expect(run(await makeDoc(), [])).rejects.toMatchObject({ code: 'no-marks' });
  });

  it('every hostile file gets its exact plain error, never a crash', async () => {
    await expect(run(makeLockedPdf(), [mark({})])).rejects.toMatchObject({ code: 'locked' });
    for (const f of hostileFiles()) {
      const code = await run(f.bytes, [mark({})]).then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});

describe('picture of text size', () => {
  it('keeps a picture of text within the pixel budget, at the same shape', () => {
    expect(pictureShrink(2_000, 500)).toBe(1);
    const k = pictureShrink(8_000, 8_000);
    expect(k).toBeLessThan(1);
    expect(Math.round(8_000 * k) * Math.round(8_000 * k)).toBeLessThanOrEqual(MAX_PICTURE_PIXELS * 1.001);
    // Four bytes a pixel while it is drawn: at most 64 MB, not the 256 MB an 8,000 x 8,000 picture would take.
    expect(MAX_PICTURE_PIXELS * 4).toBeLessThanOrEqual(64 * 1024 * 1024);
  });
});
