// Compress PDF "To a size in KB": the result really fits, opens with the same pages and text, uses the gentlest
// setting that fits, and a PDF with no photos stops after one try. Every PDF and photo is made up here (rule 3).
import { PDFDocument } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { resizePixels } from '../../src/tools/compress-image/compress.ts';
import { compressPdf, compressPdfToSize, SIZE_STEPS, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { codecs, errorOf, initDecoders } from '../support/image-codecs.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { photo } from '../support/images.ts';
import { pdfWithText } from '../support/pdf-text.ts';

beforeAll(initDecoders);

let encodes = 0;
const codec: Codec = {
  decodeJpeg: (b) => codecs.decodeJpeg(b),
  encodeJpeg: (px, q, gray) => {
    encodes++;
    return codecs.encodeJpeg(px, q, gray);
  },
  resize: resizePixels,
};

const buf = (u: Uint8Array) => Uint8Array.from(u).buffer as ArrayBuffer;

/** A one-page scan, as a phone scanner app saves it: an A4 page that is one big camera-quality photo, plus a text line. */
async function scanPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfWithText([['प्रमाण पत्र ₹500']]));
  const scan = await doc.embedJpg(await codecs.encodeJpeg(photo(2480, 3508), 92));
  doc.getPage(0).drawImage(scan, { x: 0, y: 0, width: 595, height: 842 });
  return doc.save({ useObjectStreams: false });
}

async function pagesAndText(bytes: Uint8Array): Promise<{ pages: number; text: string }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const c = await (await doc.getPage(1)).getTextContent();
    return { pages: doc.numPages, text: c.items.map((it) => ('str' in it ? it.str : '')).join('') };
  } finally {
    await task.destroy();
  }
}

describe('Compress PDF to a size in KB', () => {
  it('brings a one-page scan under 200 KB and under 100 KB, still opening with its page and text', { timeout: 120_000 }, async () => {
    const scan = await scanPdf();
    expect(scan.length).toBeGreaterThan(1_000_000);
    for (const target of [200_000, 100_000]) {
      const r = await compressPdfToSize({ name: 'scan.pdf', bytes: buf(scan) }, 0, target, codec);
      expect(r.missed, `${target}`).toBe(false);
      expect(r.bytes.length, `${target}`).toBeLessThanOrEqual(target);
      const read = await pagesAndText(r.bytes);
      expect(read.pages).toBe(1);
      expect(read.text).toContain('₹500');
    }
  });

  it('uses the gentlest setting that fits', { timeout: 120_000 }, async () => {
    const scan = await scanPdf();
    const balanced = await compressPdf({ name: 'scan.pdf', bytes: buf(scan) }, 0, 'balanced', codec);
    const strong = await compressPdf({ name: 'scan.pdf', bytes: buf(scan) }, 0, 'strong', codec);
    expect(strong.bytes.length).toBeLessThan(balanced.bytes.length);
    // A limit Balanced already meets gives the Balanced result, not a smaller and softer one.
    const roomy = await compressPdfToSize({ name: 'scan.pdf', bytes: buf(scan) }, 0, balanced.bytes.length, codec);
    expect(roomy.bytes.length).toBe(balanced.bytes.length);
    // A limit between the two gives the Strong result.
    const between = await compressPdfToSize({ name: 'scan.pdf', bytes: buf(scan) }, 0, balanced.bytes.length - 1, codec);
    expect(between.bytes.length).toBe(strong.bytes.length);
  });

  it('gives the smallest result and says so when no setting fits', { timeout: 120_000 }, async () => {
    const scan = await scanPdf();
    const r = await compressPdfToSize({ name: 'scan.pdf', bytes: buf(scan) }, 0, 10_000, codec);
    expect(r.missed).toBe(true);
    const last = await compressPdf({ name: 'scan.pdf', bytes: buf(scan) }, 0, SIZE_STEPS.at(-1)!, codec);
    expect(r.bytes.length).toBe(last.bytes.length);
    expect(r.bytes.length).toBeLessThan(scan.length / 5);
  });

  it('a PDF with no photos is tried once, not once per setting', async () => {
    const lines = Array.from({ length: 200 }, (_, i) => `Typed line ${i + 1}, वेतन ₹${i}`);
    const text = pdfWithText([lines, lines]);
    encodes = 0;
    const shares: number[] = [];
    const r = await compressPdfToSize({ name: 'text.pdf', bytes: buf(text) }, 0, 1_000, codec, (s) => shares.push(s));
    expect(text.length).toBeGreaterThan(1_000);
    expect(r.missed).toBe(true);
    expect(r.tried).toBe(0);
    expect(encodes).toBe(0);
    // One pass only: every share before the final 1 is within the first setting's part of the progress bar.
    expect(shares.at(-1)).toBe(1);
    for (const s of shares.slice(0, -1)) expect(s).toBeLessThanOrEqual(1 / SIZE_STEPS.length);
  });

  it('every hostile PDF gets the same fixed outcome as the other settings, never a crash', async () => {
    const expected: Record<string, string> = { 'empty.pdf': 'damaged@0', 'truncated.pdf': 'damaged@0', 'locked.pdf': 'locked@0', 'notes.pdf': 'damaged@0' };
    for (const f of hostileFiles().filter((h) => h.name.endsWith('.pdf'))) {
      expect(await errorOf(compressPdfToSize({ name: f.name, bytes: buf(f.bytes) }, 0, 100_000, codec)), f.name).toBe(expected[f.name]);
    }
  }, 60_000);
});
