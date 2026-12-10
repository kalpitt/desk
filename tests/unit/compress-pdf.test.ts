// Compress PDF: real outcomes. The file gets smaller, opens in pdf.js with the same pages and the same text (Hindi and
// ₹ included), photos keep their place and colour, and a file that cannot shrink comes back unchanged.
// Every PDF and photo is made up here (AGENTS.md rule 3).
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { resizePixels } from '../../src/tools/compress-image/compress.ts';
import { compressPdf, inflateCapped, jpegOrientation, LIMITS, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { extractText, type TextSource } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { codecs, decodeJpeg, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { zlibSync as deflateSync } from 'fflate';

const original = { ...LIMITS };
afterEach(() => Object.assign(LIMITS, original));

const codec: Codec = {
  decodeJpeg: (b) => codecs.decodeJpeg(b),
  encodeJpeg: (px, q, gray) => codecs.encodeJpeg(px, q, gray),
  resize: resizePixels,
};

beforeAll(initDecoders);

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const t of opened.splice(0)) await t.destroy();
});

async function open(bytes: Uint8Array): Promise<TextSource & { numPages: number }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  opened.push(task);
  return (await task.promise) as unknown as TextSource & { numPages: number };
}

const textOf = async (b: Uint8Array) => extractText(await open(b), parsePages(''), true);
const buf = (u: Uint8Array) => Uint8Array.from(u).buffer as ArrayBuffer;

/** A two-page PDF with Hindi text, a big camera-quality photo and a grey photo, saved without any packing. */
async function photoPdf(): Promise<Uint8Array> {
  const lines = Array.from({ length: 30 }, (_, i) => `Page two text, line ${i + 1}`);
  const doc = await PDFDocument.load(pdfWithText([['वेतन पर्ची ₹1,00,000.50', 'Second line'], lines]));
  const big = await doc.embedJpg(await codecs.encodeJpeg(photo(3000, 2000), 95));
  const grey = await doc.embedJpg(await codecs.encodeJpeg(photo(1000, 800), 95, true));
  doc.getPage(0).drawImage(big, { x: 40, y: 300, width: 500, height: 333 });
  doc.getPage(1).drawImage(grey, { x: 40, y: 300, width: 300, height: 240 });
  // A leftover from an earlier edit: an object nothing points to.
  doc.context.register(doc.context.stream('x'.repeat(50_000)));
  return doc.save({ useObjectStreams: false });
}

/** The photos in a PDF, as [width, height, filter, components of the JPEG]. */
async function photos(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const out: { w: number; h: number; jpeg: Uint8Array }[] = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
      out.push({ w: Number(o.dict.get(PDFName.of('Width'))?.toString()), h: Number(o.dict.get(PDFName.of('Height'))?.toString()), jpeg: o.contents });
    }
  }
  return out.sort((a, b) => b.w - a.w);
}

describe('compressPdf', () => {
  it('makes a photo PDF much smaller and keeps pages and text exactly', async () => {
    const before = await photoPdf();
    const r = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'balanced', codec);
    expect(r.bytes.length).toBeLessThan(before.length / 2);
    expect(r.photos).toBe(2);
    expect((await open(r.bytes)).numPages).toBe(2);
    expect(await textOf(r.bytes)).toBe(await textOf(before));
    expect(await textOf(r.bytes)).toContain('वेतन पर्ची ₹1,00,000.50');
    const [big, grey] = await photos(r.bytes);
    // Balanced: the long side comes down to 1800 pixels, the shape stays the same.
    expect([big!.w, big!.h]).toEqual([1800, 1200]);
    // The grey photo was already small enough in pixels: only its quality changed, and it is still grey.
    expect([grey!.w, grey!.h]).toEqual([1000, 800]);
    const px = await decodeJpeg(Uint8Array.from(grey!.jpeg).buffer as ArrayBuffer);
    expect(px.width).toBe(1000);
    // The JPEG really has one channel (SOF component count is 1).
    const sof = grey!.jpeg.findIndex((v, i) => v === 0xff && (grey!.jpeg[i + 1] === 0xc0 || grey!.jpeg[i + 1] === 0xc2));
    expect(grey!.jpeg[sof + 9]).toBe(1);
  }, 60_000);

  it('the photo keeps its colours after shrinking', async () => {
    const before = await photoPdf();
    const r = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'strong', codec);
    const [big] = await photos(r.bytes);
    expect([big!.w, big!.h]).toEqual([1200, 800]);
    const out = await decodeJpeg(Uint8Array.from(big!.jpeg).buffer as ArrayBuffer);
    const ref = await resizePixels(photo(3000, 2000), 1200, 800);
    let diff = 0;
    for (let i = 0; i < out.data.length; i += 4) diff += Math.abs((out.data[i] as number) - (ref.data[i] as number));
    expect(diff / (out.data.length / 4)).toBeLessThan(12);
  }, 60_000);

  it('strong is smaller than balanced, and lossless leaves photos untouched', async () => {
    const before = await photoPdf();
    const strong = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'strong', codec);
    const balanced = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'balanced', codec);
    const lossless = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'lossless', codec);
    expect(strong.bytes.length).toBeLessThan(balanced.bytes.length);
    expect(lossless.photos).toBe(0);
    expect(lossless.bytes.length).toBeLessThan(before.length);
    const [a, b] = [await photos(before), await photos(lossless.bytes)];
    expect(b.map((p) => p.jpeg)).toEqual(a.map((p) => p.jpeg));
    expect(await textOf(lossless.bytes)).toBe(await textOf(before));
  }, 60_000);

  it('drops leftovers nothing points to and packs unpacked text', async () => {
    const before = await photoPdf();
    const r = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'lossless', codec);
    const doc = await PDFDocument.load(r.bytes);
    const big = doc.context.enumerateIndirectObjects().some(([, o]) => o instanceof PDFRawStream && o.contents.length >= 50_000 && !o.dict.get(PDFName.of('Subtype')));
    expect(big).toBe(false);
    {
      const page = doc.getPage(1);
      const contents = doc.context.lookup(page.node.get(PDFName.of('Contents')));
      const parts = contents instanceof PDFArray ? contents.asArray().map((r) => doc.context.lookup(r)) : [contents];
      // Page two's text (30 lines) was stored unpacked; tiny parts (under 64 bytes, such as pdf-lib's q/Q wrappers) are not worth it.
      const text = parts.find((c) => new TextDecoder().decode(decodePDFRawStream(c as PDFRawStream).decode()).includes('Tj')) as PDFRawStream;
      expect(text.dict.get(PDFName.of('Filter'))?.toString()).toBe('/FlateDecode');
    }
  }, 60_000);

  it('gives the original back when nothing can be saved', async () => {
    const tiny = await (async () => {
      const once = await compressPdf({ name: 'a.pdf', bytes: buf(pdfWithText([['hello']])) }, 0, 'strong', codec);
      return once.bytes;
    })();
    const again = await compressPdf({ name: 'a.pdf', bytes: buf(tiny) }, 0, 'strong', codec);
    expect(again.bytes).toEqual(tiny);
    expect(again.photos).toBe(0);
  });

  it('leaves a photo with an orientation tag alone, since a PDF ignores the tag', async () => {
    const jpeg = jpegWithMetadata(await codecs.encodeJpeg(photo(2400, 1600), 95), makeExif({ orientation: 6 }), false);
    expect(jpegOrientation(jpeg)).toBe(6);
    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(jpeg);
    doc.addPage().drawImage(img, { x: 0, y: 0, width: 300, height: 200 });
    const before = await doc.save();
    const r = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'strong', codec);
    expect(r.photos).toBe(0);
    expect((await photos(r.bytes))[0]!.jpeg).toEqual((await photos(before))[0]!.jpeg);
  }, 60_000);

  it('refuses locked and damaged files with a plain error', async () => {
    const doc = await PDFDocument.load(pdfWithText([['secret']]));
    doc.encrypt({ userPassword: 'pw', ownerPassword: 'pw', algorithm: 'AES-256' });
    const locked = await doc.save({ useObjectStreams: false });
    expect(await errorOf(compressPdf({ name: 'a.pdf', bytes: buf(locked) }, 0, 'balanced', codec))).toBe('locked@0');
    expect(await errorOf(compressPdf({ name: 'a.pdf', bytes: buf(new TextEncoder().encode('%PDF-1.7 broken')) }, 0, 'balanced', codec))).toBe('damaged@0');
  });

  it('will not unpack a part past the size limit (a Flate bomb)', () => {
    LIMITS.maxUnpackedBytes = 1000;
    expect(inflateCapped(deflateSync(new Uint8Array(5000)))).toBeNull();
    expect(inflateCapped(deflateSync(new Uint8Array(500)))!.length).toBe(500);
    expect(inflateCapped(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
