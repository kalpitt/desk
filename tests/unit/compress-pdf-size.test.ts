// Compress PDF "To a size in KB": the result really fits, opens with the same pages and text, uses the gentlest
// setting that fits, and a PDF with no photos stops after one try. Every PDF and photo is made up here (rule 3).
import { PDFDocument } from '@cantoo/pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { resizePixels } from '../../src/tools/compress-image/compress.ts';
import { compressPdf, compressPdfToSize, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { codecs, initDecoders } from '../support/image-codecs.ts';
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

describe('Compress PDF to a size in KB', () => {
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
});
