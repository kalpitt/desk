// Compress PDF: real outcomes. The file gets smaller, opens in pdf.js with the same pages and the same text (Hindi and
// ₹ included), photos keep their place and colour, and a file that cannot shrink comes back unchanged.
// Every PDF and photo is made up here (AGENTS.md rule 3).
import { concatTransformationMatrix, decodePDFRawStream, drawObject, PDFArray, type PDFDict, PDFDocument, PDFName, PDFRawStream, popGraphicsState, pushGraphicsState, type PDFRef } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { resizePixels } from '../../src/tools/compress-image/compress.ts';
import { compressPdf, inflateCapped, LIMITS, type Codec } from '../../src/tools/compress-pdf/shrink.ts';
import { jpegOrientation } from '../../src/tools/jpg-to-pdf/orientation.ts';
import { extractText, type TextSource } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { codecs, decodeJpeg, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { zlibSync as deflateSync } from 'fflate';
import { hostileFiles } from '../fixtures/hostile.ts';
import { ascii85Encode, asciiHexEncode, runLengthEncode, wrappedPhotoPdf } from '../support/pdf-filters.ts';
import { ascii85, asciiHex, runLength } from '../../src/tools/compress-pdf/unwrap.ts';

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

  it('never decodes a photo whose own header disagrees with the PDF (a JPEG claiming 9000 by 9000)', async () => {
    const jpeg = await codecs.encodeJpeg(photo(2400, 1600), 95);
    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(jpeg);
    doc.addPage().drawImage(img, { x: 0, y: 0, width: 300, height: 200 });
    const honest = await doc.save();
    // Change the JPEG's own size (in its SOF header) and leave the PDF's Width and Height at 2400 by 1600.
    const lying = honest.slice();
    for (let i = 0; i + 9 < lying.length; i++) {
      if (lying[i] === 0xff && (lying[i + 1] === 0xc0 || lying[i + 1] === 0xc2) && lying[i + 5] === 1600 >> 8 && lying[i + 6] === (1600 & 255)) {
        lying.set([9000 >> 8, 9000 & 255, 9000 >> 8, 9000 & 255], i + 5);
        break;
      }
    }
    expect(lying).not.toEqual(honest);
    let decoded = 0;
    const counting: Codec = { ...codec, decodeJpeg: (b) => (decoded++, codec.decodeJpeg(b)) };
    const r = await compressPdf({ name: 'a.pdf', bytes: buf(lying) }, 0, 'strong', counting);
    expect(decoded).toBe(0);
    expect(r.photos).toBe(0);
  }, 60_000);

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

  it('leaves CMYK photos and JBIG2 scans exactly as they are, and keeps a masked photo and its mask the same size', async () => {
    const doc = await PDFDocument.load(pdfWithText([['Edge cases ₹']]));
    const ctx = doc.context;
    const page = doc.getPage(0);
    const image = (bytes: Uint8Array, dict: Record<string, unknown>): PDFRef =>
      ctx.register(PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Image', BitsPerComponent: 8, Length: bytes.length, ...dict }) as PDFDict, bytes));
    const draw = (ref: PDFRef, tag: string) => {
      const name = page.node.newXObject(tag, ref);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(100, 0, 0, 80, 20, 20), drawObject(name), popGraphicsState());
    };
    // A big JPEG marked CMYK: the shrinker only re-encodes RGB and grey, so this must come back byte for byte.
    const cmykJpeg = await codecs.encodeJpeg(photo(2600, 1700), 95);
    draw(image(cmykJpeg, { Width: 2600, Height: 1700, ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode' }), 'Cmyk');
    // A JBIG2 scan (made-up bytes): not a JPEG, so never touched.
    const jbig2 = Uint8Array.from({ length: 60_000 }, (_, i) => (i * 7919 + 13) % 251);
    draw(image(jbig2, { Width: 1234, Height: 777, BitsPerComponent: 1, ColorSpace: 'DeviceGray', Filter: 'JBIG2Decode' }), 'Scan');
    // A photo with a soft mask: both may get a new quality, but neither may change size, or they would not line up.
    const maskJpeg = await codecs.encodeJpeg(photo(2400, 1600), 95, true);
    const mask = image(maskJpeg, { Width: 2400, Height: 1600, ColorSpace: 'DeviceGray', Filter: 'DCTDecode' });
    const masked = await codecs.encodeJpeg(photo(2400, 1600), 95);
    draw(image(masked, { Width: 2400, Height: 1600, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode', SMask: mask }), 'Masked');
    const before = await doc.save({ useObjectStreams: false });

    const r = await compressPdf({ name: 'a.pdf', bytes: buf(before) }, 0, 'strong', codec);
    expect((await open(r.bytes)).numPages).toBe(1);
    expect(await textOf(r.bytes)).toContain('Edge cases ₹');
    const out = await PDFDocument.load(r.bytes);
    const images = out.context
      .enumerateIndirectObjects()
      .map(([, o]) => o)
      .filter((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype'))?.toString() === '/Image');
    const byWidth = (w: number) => images.filter((o) => o.dict.get(PDFName.of('Width'))?.toString() === String(w));
    expect(byWidth(2600)).toHaveLength(1);
    expect(byWidth(2600)[0]!.contents).toEqual(cmykJpeg);
    expect(byWidth(1234)).toHaveLength(1);
    expect(byWidth(1234)[0]!.contents).toEqual(jbig2);
    // Strong would bring a plain photo down to 1200 pixels; the masked photo and its mask stay 2400 x 1600.
    const big = byWidth(2400);
    expect(big).toHaveLength(2);
    for (const o of big) expect(o.dict.get(PDFName.of('Height'))?.toString()).toBe('1600');
    const withMask = big.find((o) => o.dict.get(PDFName.of('SMask')) !== undefined)!;
    const maskOut = out.context.lookup(withMask.dict.get(PDFName.of('SMask'))) as PDFRawStream;
    expect(maskOut.dict.get(PDFName.of('Width'))?.toString()).toBe('2400');
    expect(images).toHaveLength(4);
    // The CMYK photo is counted, so the page can say why the file barely shrank.
    expect(r.skipped).toBe(1);
  }, 60_000);

  // Some scanners store each photo as JPEG written out as text (ASCII85) or packed again. Kalpit's 18.5 MB scan came
  // back "less than 1% smaller" because these were skipped in silence.
  for (const layers of [['ASCII85Decode'], ['ASCIIHexDecode'], ['FlateDecode'], ['RunLengthDecode'], ['FlateDecode', 'ASCII85Decode']]) {
    it(`shrinks a scan whose photo sits behind ${layers.join(' + ')}`, async () => {
      const { pdf } = await wrappedPhotoPdf(layers);
      const r = await compressPdf({ name: 'scan.pdf', bytes: buf(pdf) }, 0, 'balanced', codec);
      expect(r.photos).toBe(1);
      expect(r.skipped).toBe(0);
      expect(r.bytes.length).toBeLessThan(pdf.length / 3);
      expect(await textOf(r.bytes)).toContain('स्कैन की गई रसीद ₹2,500');
      const out = await PDFDocument.load(r.bytes);
      const img = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype'))?.toString() === '/Image')!;
      // The new photo is stored as a plain JPEG, which pdf.js and the JPEG decoder both read.
      expect(img.dict.get(PDFName.of('Filter'))?.toString()).toBe('/DCTDecode');
      expect([img.dict.get(PDFName.of('Width'))?.toString(), img.dict.get(PDFName.of('Height'))?.toString()]).toEqual(['1800', '1200']);
      const px = await decodeJpeg(Uint8Array.from(img.contents).buffer as ArrayBuffer);
      expect([px.width, px.height]).toEqual([1800, 1200]);
      expect((await open(r.bytes)).numPages).toBe(1);
    }, 60_000);
  }

  it('lossless takes the text layer off a wrapped photo but keeps the JPEG byte for byte', async () => {
    const { pdf, jpeg } = await wrappedPhotoPdf(['ASCII85Decode']);
    const r = await compressPdf({ name: 'scan.pdf', bytes: buf(pdf) }, 0, 'lossless', codec);
    expect(r.photos).toBe(0);
    // ASCII85 makes data 25% bigger: taking it off saves about a fifth.
    expect(r.bytes.length).toBeLessThan(pdf.length * 0.85);
    const [only] = await photos(r.bytes);
    expect(only!.jpeg).toEqual(jpeg);
  }, 60_000);

  it('counts a wrapped photo it cannot unwrap (a predictor, an unknown layer) and leaves it as it is', async () => {
    for (const [layers, parms] of [[['LZWDecode']], [['FlateDecode'], [{ Predictor: 12, Columns: 4 }, null]]] as [string[], unknown[]?][]) {
      const { pdf } = await wrappedPhotoPdf(layers, parms);
      const r = await compressPdf({ name: 'scan.pdf', bytes: buf(pdf) }, 0, 'balanced', codec);
      expect(r.photos, layers.join()).toBe(0);
      expect(r.skipped, layers.join()).toBe(1);
    }
  }, 60_000);

  it('every hostile PDF gets a fixed outcome, never a crash', async () => {
    const expected: Record<string, string> = { 'empty.pdf': 'damaged@0', 'truncated.pdf': 'damaged@0', 'locked.pdf': 'locked@0', 'notes.pdf': 'damaged@0' };
    const pdfs = hostileFiles().filter((f) => f.name.endsWith('.pdf'));
    expect(pdfs.map((f) => f.name).sort()).toEqual(Object.keys(expected).sort());
    for (const f of pdfs) {
      expect(await errorOf(compressPdf({ name: f.name, bytes: buf(f.bytes) }, 0, 'balanced', codec)), f.name).toBe(expected[f.name]);
    }
  }, 60_000);

  it('unwraps ASCII85, hex and run length exactly, and refuses damaged or oversized data', () => {
    const data = Uint8Array.from({ length: 1003 }, (_, i) => (i < 400 ? 0 : (i * 31) % 256));
    expect(ascii85(ascii85Encode(data), 10_000)).toEqual(data);
    expect(asciiHex(asciiHexEncode(data))).toEqual(data);
    expect(runLength(runLengthEncode(data), 10_000)).toEqual(data);
    // Known values from the PDF specification's alphabet: "9jqo^" is "Man ".
    expect(new TextDecoder().decode(ascii85(new TextEncoder().encode('9jqo^~>'), 1000)!)).toBe('Man ');
    expect(asciiHex(new TextEncoder().encode('4 1 4>'))).toEqual(Uint8Array.from([0x41, 0x40]));
    expect(ascii85(new TextEncoder().encode('9jqo^v~>'), 1000)).toBeNull();
    expect(ascii85(new TextEncoder().encode('s8W-"'), 1000)).toBeNull();
    // An ASCII85 bomb: each "z" alone gives four zero bytes. 1000 of them would give 4000 bytes, past a 1000-byte limit.
    expect(ascii85(new Uint8Array(1000).fill(0x7a), 1000)).toBeNull();
    expect(ascii85(new Uint8Array(250).fill(0x7a), 1000)).toEqual(new Uint8Array(1000));
    expect(asciiHex(new TextEncoder().encode('4G>'))).toBeNull();
    // A run-length bomb: 2 bytes that ask for 128 copies each, again and again.
    const bomb = new Uint8Array(20_000).map((_, i) => (i % 2 === 0 ? 129 : 7));
    expect(runLength(bomb, 1000)).toBeNull();
    expect(runLength(Uint8Array.from([5, 1, 2]), 1000)).toBeNull();
  });

  it('will not unpack a part past the size limit (a Flate bomb)', () => {
    LIMITS.maxUnpackedBytes = 1000;
    expect(inflateCapped(deflateSync(new Uint8Array(5000)))).toBeNull();
    expect(inflateCapped(deflateSync(new Uint8Array(500)))!.length).toBe(500);
    expect(inflateCapped(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
