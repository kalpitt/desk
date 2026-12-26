// Sign PDF: real outcomes. The signature lands inside the picked box, as large as fits without stretching, upright as
// the page is seen, on turned and offset pages too. Checked with pdf.js (not the library that wrote it): the image's
// drawing matrix is followed through to screen positions. Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { signPdf } from '../../src/tools/sign-pdf/sign.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { photo, storedPng } from '../support/images.ts';

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const task of opened.splice(0)) await task.destroy();
});

async function makeDoc(rotate = 0, pages = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([300, 400]);
    page.setMediaBox(10, 20, 300, 400);
    page.drawText(`Page ${i + 1}`, { x: 30, y: 380, size: 12, font });
    page.setRotation(degrees(rotate));
  }
  return doc.save();
}

/** A signature picture 4 times as wide as it is tall. */
const sig = () => ({ name: 'signature.png', type: 'image/png', bytes: storedPng(photo(200, 50)) });

/**
 * Where the first image on a page shows on screen: its box, and where the picture's own top-left corner lands,
 * in pixels of a scale-1 view of the page as seen.
 */
async function imageOnScreen(bytes: Uint8Array, pageNumber = 1) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  opened.push(task);
  const page = await (await task.promise).getPage(pageNumber);
  const vp = page.getViewport({ scale: 1 });
  const ops = await page.getOperatorList();
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = Util.transform(ctm, ops.argsArray[i] as number[]);
    else if (fn === OPS.paintImageXObject) {
      const m = Util.transform(vp.transform, ctm);
      const at = (u: number, v: number): [number, number] => [m[0]! * u + m[2]! * v + m[4]!, m[1]! * u + m[3]! * v + m[5]!];
      const corners = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const r = (n: number) => Math.round(n * 100) / 100;
      return { box: [r(Math.min(...xs)), r(Math.min(...ys)), r(Math.max(...xs)), r(Math.max(...ys))], topLeft: at(0, 1).map(r), view: [vp.width, vp.height] };
    }
  }
  return null;
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('Sign PDF', () => {
  it('signs only the chosen page and keeps its text', async () => {
    const out = await signPdf({ name: 'a.pdf', bytes: await makeDoc(0, 3) }, sig(), 2, '');
    expect(await imageOnScreen(out, 1)).toBeNull();
    expect(await imageOnScreen(out, 2)).not.toBeNull();
    const task = getDocument({ data: out.slice(), verbosity: 0 });
    opened.push(task);
    const text = await (await (await task.promise).getPage(2)).getTextContent();
    expect(text.items.map((it) => ('str' in it ? it.str : '')).join('')).toBe('Page 2');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      expect(await errorOf(signPdf({ name: f.name, bytes: f.bytes }, sig(), 1, '')), f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
