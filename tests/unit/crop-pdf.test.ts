// Crop PDF: real outcomes. The result opens in pdf.js (not the library that wrote it), the chosen pages show exactly
// the picked part of the page, turned pages are cropped where the box was drawn, and the text is still there.
// Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { regionFractions, regionValue } from '../../src/shell/region.ts';
import { areaToBox, cropPdf, toBox, visibleBox } from '../../src/tools/crop-pdf/crop.ts';
import { extractText } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

interface PageSpec {
  media?: [number, number, number, number];
  crop?: [number, number, number, number];
  rotate?: number;
}

async function makeDoc(specs: PageSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [i, s] of specs.entries()) {
    const [x0, y0, x1, y1] = s.media ?? [0, 0, 300, 400];
    const page = doc.addPage([x1 - x0, y1 - y0]);
    page.setMediaBox(x0, y0, x1 - x0, y1 - y0);
    if (s.crop) page.setCropBox(s.crop[0], s.crop[1], s.crop[2] - s.crop[0], s.crop[3] - s.crop[1]);
    // Helvetica cannot draw ₹ or Hindi; the Hindi and ₹ test below uses pdfWithText instead.
    page.drawText(`Page ${i + 1}`, { x: x0 + 20, y: y1 - 50, size: 14, font });
    if (s.rotate) page.setRotation(degrees(s.rotate));
  }
  return doc.save();
}

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const task of opened.splice(0)) await task.destroy();
});

async function open(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  opened.push(task);
  return task.promise;
}

/** Each page's seen box as pdf.js reports it: [left, bottom, right, top]. */
async function views(bytes: Uint8Array): Promise<number[][]> {
  const doc = await open(bytes);
  const out: number[][] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await doc.getPage(i)).view.map((n) => Math.round(n * 100) / 100));
  return out;
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

/** The area value the picker sends for a box drawn on a W by H picture. */
const area = (x: number, y: number, w: number, h: number, W: number, H: number) => regionValue({ x, y, w, h }, W, H);

describe('area values', () => {
  it('carry the size of the picture they were drawn on, and read back as fractions', () => {
    expect(area(30, 40, 150, 200, 300, 400)).toBe('30,40,150,200,300,400');
    expect(regionFractions('30,40,150,200,300,400')).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 });
    // A box past the edge is cut at the edge.
    expect(regionFractions('150,200,300,400,300,400')).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    for (const bad of ['', '1,2,3,4', 'a,b,c,d,e,f', '0,0,0,10,10,10', '10,0,5,5,10,10', '0,0,5,5,0,10', '-1,0,5,5,10,10']) {
      expect(regionFractions(bad), bad).toBeNull();
    }
  });
});

describe('the box on screen to the box in the file', () => {
  it('matches where pdf.js draws each point, for every turn and an offset, pre-cropped page', async () => {
    for (const rotate of [0, 90, 180, 270]) {
      const spec: PageSpec = { media: [10, 20, 310, 420], crop: [30, 40, 290, 400], rotate };
      const page = await (await open(await makeDoc([spec]))).getPage(1);
      const vp = page.getViewport({ scale: 1 });
      const f = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
      const seen = visibleBox(toBox({ x: 10, y: 20, width: 300, height: 400 }), toBox({ x: 30, y: 40, width: 260, height: 360 }));
      const box = areaToBox(f, seen, rotate);
      const [ax, ay] = vp.convertToPdfPoint(f.x * vp.width, f.y * vp.height) as [number, number];
      const [bx, by] = vp.convertToPdfPoint((f.x + f.w) * vp.width, (f.y + f.h) * vp.height) as [number, number];
      const want = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
      expect([box.x0, box.y0, box.x1, box.y1].map((n) => Math.round(n * 1000) / 1000), `rotate ${rotate}`).toEqual(want.map((n) => Math.round(n * 1000) / 1000));
    }
  });

  it('ignores a crop box outside the page, and turns round a box stored corners first', () => {
    const media = { x0: 0, y0: 0, x1: 100, y1: 100 };
    expect(visibleBox(media, { x0: 200, y0: 200, x1: 300, y1: 300 })).toEqual(media);
    expect(toBox({ x: 100, y: 100, width: -100, height: -50 })).toEqual({ x0: 0, y0: 50, x1: 100, y1: 100 });
  });
});

describe('Crop PDF', () => {
  it('crops every page to the picked part, text intact', async () => {
    // The box covers the top half of a 300 by 400 page, drawn on a 600 by 800 preview.
    const r = await cropPdf({ name: 'scan ₹.pdf', bytes: await makeDoc([{}, {}, {}]) }, 0, area(0, 0, 600, 400, 600, 800), parsePages(''));
    expect(r.cropped).toBe(3);
    expect(await views(r.bytes)).toEqual([
      [0, 200, 300, 400],
      [0, 200, 300, 400],
      [0, 200, 300, 400],
    ]);
    const doc = await open(r.bytes);
    const text = await (await doc.getPage(2)).getTextContent();
    expect(text.items.map((it) => ('str' in it ? it.str : '')).join('')).toBe('Page 2');
  });

  it('keeps Hindi and ₹ text exactly as typed after cropping', async () => {
    const lines = ['वेतन पर्ची ₹1,00,000.50', 'खाता संख्या: नकली-0001', 'Rent ₹ 25,000'];
    const before = pdfWithText([lines, ['दूसरा पृष्ठ ₹']]);
    // Top half of each 595 by 842 page: the lines sit near the top, so they stay in the seen part.
    const r = await cropPdf({ name: 'वेतन ₹.pdf', bytes: before }, 0, area(0, 0, 595, 421, 595, 842), parsePages(''));
    expect(r.cropped).toBe(2);
    expect(await views(r.bytes)).toEqual([
      [0, 421, 595, 842],
      [0, 421, 595, 842],
    ]);
    expect(await extractText(await open(r.bytes), parsePages(''), true)).toBe(await extractText(await open(before), parsePages(''), true));
    expect(await extractText(await open(r.bytes), parsePages('1'), false)).toBe(lines.join('\n'));
  });

  it('crops only the listed pages, each by its own share, inside a crop box already there', async () => {
    const bytes = await makeDoc([{}, { media: [0, 0, 600, 800] }, { crop: [100, 100, 200, 300] }]);
    // Keep the middle: a quarter in from each side.
    const r = await cropPdf({ name: 'a.pdf', bytes }, 0, area(25, 25, 50, 50, 100, 100), parsePages('2-3'));
    expect(r.cropped).toBe(2);
    expect(await views(r.bytes)).toEqual([
      [0, 0, 300, 400],
      [150, 200, 450, 600],
      [125, 150, 175, 250],
    ]);
  });

  it('crops a turned page where the box was drawn on screen', async () => {
    // A 300 by 400 page turned a quarter clockwise is seen as 400 wide and 300 tall, its top on the right. Keep its
    // left half on screen, which is the bottom half of the page in the file.
    const r = await cropPdf({ name: 'turned.pdf', bytes: await makeDoc([{ rotate: 90 }]) }, 0, area(0, 0, 200, 300, 400, 300), parsePages(''));
    expect(await views(r.bytes)).toEqual([[0, 0, 300, 200]]);
  });

  it('gives the original back when the box is the whole page', async () => {
    const bytes = await makeDoc([{}]);
    const r = await cropPdf({ name: 'a.pdf', bytes }, 0, '', parsePages(''));
    expect(r.cropped).toBe(0);
    expect(r.bytes).toEqual(bytes);
  });

  it('a page list beyond the end, and a locked file, get codes', async () => {
    expect(await errorOf(cropPdf({ name: 'short.pdf', bytes: await makeDoc([{}]) }, 0, area(0, 0, 5, 5, 10, 10), parsePages('2')))).toBe('bad-pages@0');
    expect(await errorOf(cropPdf({ name: 'locked.pdf', bytes: makeLockedPdf() }, 0, area(0, 0, 5, 5, 10, 10), parsePages('')))).toBe('locked@0');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(cropPdf({ name: f.name, bytes: f.bytes }, 0, area(0, 0, 5, 5, 10, 10), parsePages('')));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
