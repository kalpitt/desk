// Crop PDF: real outcomes. The result opens in pdf.js (not the library that wrote it), the chosen pages show exactly
// the picked part of the page, turned pages are cropped where the box was drawn, and the text is still there.
// Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { regionValue } from '../../src/shell/region.ts';
import { cropPdf } from '../../src/tools/crop-pdf/crop.ts';
import { extractText } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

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

describe('Crop PDF', () => {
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

  it('crops a turned page where the box was drawn on screen', async () => {
    // A 300 by 400 page turned a quarter clockwise is seen as 400 wide and 300 tall, its top on the right. Keep its
    // left half on screen, which is the bottom half of the page in the file.
    const r = await cropPdf({ name: 'turned.pdf', bytes: await makeDoc([{ rotate: 90 }]) }, 0, area(0, 0, 200, 300, 400, 300), parsePages(''));
    expect(await views(r.bytes)).toEqual([[0, 0, 300, 200]]);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(cropPdf({ name: f.name, bytes: f.bytes }, 0, area(0, 0, 5, 5, 10, 10), parsePages('')));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
