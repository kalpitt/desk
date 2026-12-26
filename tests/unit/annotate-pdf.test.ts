// Annotate PDF: real outcomes, read back with pdf.js (not the library that wrote the file). Typed text is real,
// selectable text where the box was put, upright on turned pages; ₹ survives; Hindi words become a picture; a white box
// covers but does not remove what is under it. Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { type Mark } from '../../src/shell/marks.ts';
import { annotatePdf, type DrawText } from '../../src/tools/annotate-pdf/annotate.ts';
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

describe('adding marks to a PDF', () => {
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
