// Crop PDF: real outcomes. The result opens in pdf.js (not the library that wrote it), the chosen pages show exactly
// the picked part of the page, turned pages are cropped where the box was drawn, and the text is still there.
// Every test file is made up here (AGENTS.md rule 3).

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

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(cropPdf({ name: f.name, bytes: f.bytes }, 0, area(0, 0, 5, 5, 10, 10), parsePages('')));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
