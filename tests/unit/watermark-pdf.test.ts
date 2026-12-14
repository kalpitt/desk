// Add watermark to PDF: real outcomes. Mark positions are checked through pdf.js's own view of each page (its
// viewport, which applies the crop box and /Rotate), and stamped files are read back with pdf.js.
// Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { layout } from '../../src/tools/watermark-image/layout.ts';
import { marksOnPage } from '../../src/tools/watermark-pdf/place.ts';
import { watermarkPdf, type MarkImage } from '../../src/tools/watermark-pdf/stamp.ts';
import { storedPng } from '../support/images.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';

async function makeDoc(pages: number, setup?: (doc: PDFDocument, i: number) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    doc.addPage([595, 842]).drawText(`Page text ${i + 1}`, { x: 60, y: 700, size: 14, font });
    setup?.(doc, i);
  }
  return doc.save();
}

function red(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([200, 0, 0, 255], i);
  return { data, width, height };
}
const logo: MarkImage = { bytes: new Uint8Array(storedPng(red(40, 10))), kind: 'png', aspect: 10 / 40 };

describe('placing marks on the page as shown', () => {
  for (const rotation of [0, 90, 180, 270]) {
    it(`centres and slants each copy correctly on a page turned ${rotation} degrees`, async () => {
      const bytes = await makeDoc(1, (doc) => {
        const p = doc.getPage(0);
        p.setCropBox(30, 40, 500, 700);
        p.setRotation(degrees(rotation));
      });
      const task = getDocument({ data: bytes.slice(), verbosity: 0 });
      try {
        const page = await (await task.promise).getPage(1);
        const vp = page.getViewport({ scale: 1 });
        const box = { x: 30, y: 40, width: 500, height: 700 };
        for (const place of ['tiled', 'top-left', 'bottom-right'] as const) {
          const draws = marksOnPage(box, rotation, 0.4, 0.25, place);
          const expected = layout(vp.width, vp.height, vp.width * 0.4, vp.width * 0.1, place);
          expect(draws.length).toBe(expected.length);
          draws.forEach((d, k) => {
            const a = (d.rotate * Math.PI) / 180;
            const centre = [d.x + (d.width / 2) * Math.cos(a) - (d.height / 2) * Math.sin(a), d.y + (d.width / 2) * Math.sin(a) + (d.height / 2) * Math.cos(a)];
            const along = [d.x + d.width * Math.cos(a), d.y + d.width * Math.sin(a)];
            const [cx, cy] = vp.convertToViewportPoint(centre[0]!, centre[1]!) as [number, number];
            expect(cx).toBeCloseTo(expected[k]!.x, 6);
            expect(cy).toBeCloseTo(expected[k]!.y, 6);
            // The mark's own left-to-right direction, as shown.
            const [x0, y0] = vp.convertToViewportPoint(d.x, d.y) as [number, number];
            const [x1, y1] = vp.convertToViewportPoint(along[0]!, along[1]!) as [number, number];
            expect(Math.atan2(y1 - y0, x1 - x0)).toBeCloseTo(expected[k]!.angle, 6);
          });
        }
      } finally {
        await task.destroy();
      }
    });
  }
});

async function imagesPerPage(bytes: Uint8Array): Promise<{ images: number; text: string }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const ops = await page.getOperatorList();
      const tc = await page.getTextContent();
      out.push({
        images: ops.fnArray.filter((f) => f === OPS.paintImageXObject).length,
        text: tc.items.map((it) => ('str' in it ? it.str : '')).join(''),
      });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

describe('stamping', () => {
  it('marks the chosen pages only, see-through, and keeps their text', async () => {
    const r = await watermarkPdf({ name: 'a.pdf', bytes: await makeDoc(3) }, 0, logo, { place: 'center', size: 0.6, opacity: 0.25, pages: parsePages('1, 3') });
    expect(r.marked).toBe(2);
    expect(await imagesPerPage(r.bytes)).toEqual([
      { images: 1, text: 'Page text 1' },
      { images: 0, text: 'Page text 2' },
      { images: 1, text: 'Page text 3' },
    ]);
    expect(Buffer.from(r.bytes).toString('latin1')).toMatch(/\/ca 0\.25/);
  });

  it('repeats the mark across a page and stores the picture once', async () => {
    const r = await watermarkPdf({ name: 'a.pdf', bytes: await makeDoc(2) }, 0, logo, { place: 'tiled', size: 0.3, opacity: 0.4, pages: parsePages('') });
    const pages = await imagesPerPage(r.bytes);
    expect(pages[0]!.images).toBeGreaterThan(6);
    const doc = await PDFDocument.load(r.bytes);
    const imageObjects = doc.context.enumerateIndirectObjects().filter(([, o]) => String((o as { dict?: { get(n: unknown): unknown } }).dict?.get?.(doc.context.obj('Subtype') as never) ?? '') === '/Image');
    expect(imageObjects.length).toBe(1);
  });

  it('a page list past the end, and a locked PDF, are refused', async () => {
    const pdf = await makeDoc(2);
    const opts = { place: 'center' as const, size: 0.5, opacity: 0.3 };
    await expect(watermarkPdf({ name: 'a.pdf', bytes: pdf }, 0, logo, { ...opts, pages: parsePages('3') })).rejects.toMatchObject({ code: 'bad-pages' });
    await expect(watermarkPdf({ name: 'x.pdf', bytes: makeLockedPdf() }, 0, logo, { ...opts, pages: parsePages('') })).rejects.toMatchObject({ code: 'locked' });
  });

  it('handles every hostile file with a code, never a crash', async () => {
    const opts = { place: 'center' as const, size: 0.5, opacity: 0.3, pages: parsePages('') };
    for (const f of hostileFiles()) {
      const code = await watermarkPdf({ name: f.name, bytes: f.bytes }, 0, logo, opts).then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
