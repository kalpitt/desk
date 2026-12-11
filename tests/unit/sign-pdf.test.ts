// Sign PDF: real outcomes. The signature lands inside the picked box, as large as fits without stretching, upright as
// the page is seen, on turned and offset pages too. Checked with pdf.js (not the library that wrote it): the image's
// drawing matrix is followed through to screen positions. Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { regionValue } from '../../src/shell/region.ts';
import { fitInside, pngSize, signPdf } from '../../src/tools/sign-pdf/sign.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';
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

describe('fitting the signature', () => {
  it('reads a PNG size and fits a picture inside a box without stretching, centred', () => {
    expect(pngSize(new Uint8Array(storedPng(photo(30, 20))))).toEqual({ width: 30, height: 20 });
    expect(pngSize(new Uint8Array(10))).toBeNull();
    // A 4:1 picture in a 100 by 100 box on a 100 by 100 page: 100 wide, 25 tall, in the middle.
    expect(fitInside({ x: 0, y: 0, w: 1, h: 1 }, 4, 100, 100)).toEqual({ x: 0, y: 0.375, w: 1, h: 0.25 });
  });
});

describe('Sign PDF', () => {
  for (const rotate of [0, 90, 180, 270]) {
    it(`puts the signature in the box, upright as seen, on a page turned ${rotate} degrees`, async () => {
      // A box drawn on a 1,000-pixel preview: from 10% to 90% across, 50% to 70% down.
      const turned = rotate % 180 !== 0;
      const [W, H] = turned ? [1000, 1310.34] : [763.16, 1000];
      const value = regionValue({ x: Math.round(0.1 * W), y: Math.round(0.5 * H), w: Math.round(0.8 * W), h: Math.round(0.2 * H) }, Math.round(W), Math.round(H));
      const out = await signPdf({ name: 'form.pdf', bytes: await makeDoc(rotate) }, sig(), 1, value);
      const shown = (await imageOnScreen(out))!;
      const [vw, vh] = shown.view as [number, number];
      const [x0, y0, x1, y1] = shown.box as [number, number, number, number];
      // Inside the box (a pixel of rounding allowed), 4 times as wide as tall, touching the box's long sides.
      expect(x0).toBeGreaterThanOrEqual(0.1 * vw - 1);
      expect(x1).toBeLessThanOrEqual(0.9 * vw + 1);
      expect(y0).toBeGreaterThanOrEqual(0.5 * vh - 1);
      expect(y1).toBeLessThanOrEqual(0.7 * vh + 1);
      expect((x1 - x0) / (y1 - y0)).toBeCloseTo(4, 1);
      expect(Math.max(x1 - x0 - 0.8 * vw, y1 - y0 - 0.2 * vh)).toBeGreaterThan(-2);
      // Upright: the picture's top-left corner is at the top-left of where it shows.
      expect(shown.topLeft[0]).toBeCloseTo(x0, 0);
      expect(shown.topLeft[1]).toBeCloseTo(y0, 0);
    });
  }

  it('signs only the chosen page and keeps its text', async () => {
    const out = await signPdf({ name: 'a.pdf', bytes: await makeDoc(0, 3) }, sig(), 2, '');
    expect(await imageOnScreen(out, 1)).toBeNull();
    expect(await imageOnScreen(out, 2)).not.toBeNull();
    const task = getDocument({ data: out.slice(), verbosity: 0 });
    opened.push(task);
    const text = await (await (await task.promise).getPage(2)).getTextContent();
    expect(text.items.map((it) => ('str' in it ? it.str : '')).join('')).toBe('Page 2');
  });

  it('asks for a signature, a page the file has, and refuses locked files', async () => {
    const bytes = await makeDoc();
    expect(await errorOf(signPdf({ name: 'a.pdf', bytes }, null, 1, ''))).toBe('no-signature@undefined');
    expect(await errorOf(signPdf({ name: 'a.pdf', bytes }, { name: 'x.png', type: 'image/png', bytes: new TextEncoder().encode('not a png').buffer as ArrayBuffer }, 1, ''))).toBe('no-signature@undefined');
    expect(await errorOf(signPdf({ name: 'a.pdf', bytes }, sig(), 2, ''))).toBe('bad-pages@0');
    expect(await errorOf(signPdf({ name: 'locked.pdf', bytes: makeLockedPdf() }, sig(), 1, ''))).toBe('locked@0');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      expect(await errorOf(signPdf({ name: f.name, bytes: f.bytes }, sig(), 1, '')), f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
