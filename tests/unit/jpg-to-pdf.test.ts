// JPG to PDF: real outcomes. The PDF opens in pdf.js (not the library that wrote it): one page per picture,
// in order, at the right size, and an upright JPG is stored byte for byte. Every image is made up (AGENTS.md rule 3).
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { imagesToPdf, place, type PdfOptions } from '../../src/tools/jpg-to-pdf/images-to-pdf.ts';
import { jpegOrientation } from '../../src/shell/jpeg-orientation.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<PdfOptions> = {}): PdfOptions => ({ pageSize: 'a4', orientation: 'auto', marginMm: 10, ...o });

/** Adds an EXIF block with the given orientation, as phones write. Big-endian (MM) or little-endian (II). */
function withOrientation(jpeg: Uint8Array, value: number, le = false): ArrayBuffer {
  const tiff = le
    ? [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, value, 0, 0, 0, 0, 0, 0, 0]
    : [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0];
  const body = [...new TextEncoder().encode('Exif'), 0, 0, ...tiff];
  const app1 = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
  return buf(new Uint8Array([...jpeg.subarray(0, 2), ...app1, ...jpeg.subarray(2)]));
}

async function pageSizes(bytes: Uint8Array): Promise<number[][]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out: number[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const v = (await doc.getPage(i)).getViewport({ scale: 1 });
      out.push([Math.round(v.width), Math.round(v.height)]);
    }
    return out;
  } finally {
    await task.destroy();
  }
}

describe('JPG to PDF: layout', () => {
  it('centres the picture as large as fits inside the margins, keeping its shape', () => {
    const p = place(2000, 1000, opts({ orientation: 'portrait' }));
    expect(p.page).toEqual([595.28, 841.89]);
    const margin = (10 * 72) / 25.4;
    expect(p.width).toBeCloseTo(595.28 - 2 * margin, 3);
    expect(p.height).toBeCloseTo(p.width / 2, 3);
    expect(p.y).toBeCloseTo((841.89 - p.height) / 2, 3);
  });

  it('follows each picture: wide pictures get a sideways page', () => {
    expect(place(1600, 900, opts()).page).toEqual([841.89, 595.28]);
    expect(place(900, 1600, opts()).page).toEqual([595.28, 841.89]);
    expect(place(900, 1600, opts({ pageSize: 'letter', orientation: 'landscape' })).page).toEqual([792, 612]);
  });

  it('"same shape" pages fit the picture exactly when there is no margin', () => {
    const p = place(400, 300, opts({ pageSize: 'fit', marginMm: 0 }));
    expect(p.page[0] / p.page[1]).toBeCloseTo(4 / 3, 5);
    expect([p.x, p.y]).toEqual([0, 0]);
  });
});

describe('JPG to PDF: orientation tag', () => {
  it('reads the orientation in either byte order, and 1 without one', async () => {
    const jpg = await codecs.encodeJpeg(photo(40, 20), 80);
    expect(jpegOrientation(buf(jpg))).toBe(1);
    expect(jpegOrientation(withOrientation(jpg, 6))).toBe(6);
    expect(jpegOrientation(withOrientation(jpg, 8, true))).toBe(8);
    expect(jpegOrientation(withOrientation(jpg, 77))).toBe(1);
    expect(jpegOrientation(buf(jpg.subarray(0, 30)))).toBe(1);
  });
});

describe('JPG to PDF: files', () => {
  it('one page per picture, in order; an upright JPG is stored byte for byte', async () => {
    const jpg = await codecs.encodeJpeg(photo(800, 600), 90);
    const files = [
      { name: 'वेतन ₹.jpg', bytes: buf(jpg) },
      { name: 'logo.png', bytes: storedPng(photo(200, 400, true)) },
      { name: 'banner.webp', bytes: buf(await codecs.encodeWebp(photo(300, 100), 80)) },
    ];
    const r = await imagesToPdf(files, opts(), deps);
    expect(await pageSizes(r.bytes)).toEqual([
      [842, 595],
      [595, 842],
      [842, 595],
    ]);
    // The first picture's stream is exactly the original JPG.
    const doc = await PDFDocument.load(r.bytes);
    const streams = doc.context.enumerateIndirectObjects().map(([, o]) => o).filter((o): o is PDFRawStream => o instanceof PDFRawStream);
    const jpegs = streams.filter((s) => s.dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode'));
    expect(jpegs.some((s) => Buffer.from(s.contents).equals(Buffer.from(jpg)))).toBe(true);
  });

  it('the place a photo was taken and other hidden data stay out of the PDF; the picture data is unchanged', async () => {
    const jpg = await codecs.encodeJpeg(photo(300, 200), 90);
    const withPlace = jpegWithMetadata(jpg, makeExif({ make: 'Testcam', model: 'Testcam Z9', serial: 'SN-000123', lat: [12, 58, 17.76, 'N'], lon: [77, 35, 40.56, 'E'] }));
    const r = await imagesToPdf([{ name: 'home.jpg', bytes: buf(withPlace) }], opts(), deps);
    for (const s of ['Exif', 'Testcam', 'SN-000123', 'xmpmeta']) {
      expect(Buffer.from(withPlace).includes(s), s).toBe(true);
      expect(Buffer.from(r.bytes).includes(s), s).toBe(false);
    }
    expect(Buffer.from(r.bytes).includes(Buffer.from(jpg))).toBe(true);
  });

  it('a sideways phone photo is turned upright before it goes in', async () => {
    const jpg = await codecs.encodeJpeg(photo(300, 200), 90);
    // The test decoder ignores EXIF, so stand in for the browser's turning with a decoder that returns it upright.
    const upright = { decode: async () => photo(200, 300) };
    const r = await imagesToPdf([{ name: 'phone.jpg', bytes: withOrientation(jpg, 6) }], opts({ pageSize: 'fit', marginMm: 0 }), { codecs, decoder: upright });
    const [[w, h]] = (await pageSizes(r.bytes)) as [number[]];
    expect((w as number) / (h as number)).toBeCloseTo(2 / 3, 2);
  });

  it('reports progress for each picture', async () => {
    const seen: string[] = [];
    const jpg = buf(await codecs.encodeJpeg(photo(20, 20), 80));
    await imagesToPdf([{ name: 'a.jpg', bytes: jpg }, { name: 'b.jpg', bytes: jpg }], opts(), deps, (i, done) => seen.push(`${i}${done ? '+' : '-'}`));
    expect(seen).toEqual(['0-', '0+', '1-', '1+']);
  });

  it('a damaged or hostile picture is named, never a crash', async () => {
    const good = buf(await codecs.encodeJpeg(photo(20, 20), 80));
    for (const f of hostileFiles()) {
      const code = await errorOf(imagesToPdf([{ name: 'ok.jpg', bytes: good }, { name: f.name, bytes: buf(f.bytes) }], opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});

describe('JPG to PDF: orientation tag, unusual files', () => {
  it('reads past padding bytes and stand-alone markers before the EXIF block', async () => {
    const jpg = new Uint8Array(withOrientation(await codecs.encodeJpeg(photo(40, 20), 80), 6));
    const padded = new Uint8Array([0xff, 0xd8, 0xff, 0xff, ...jpg.subarray(2)]);
    expect(jpegOrientation(padded)).toBe(6);
    const tem = new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0xff, 0xd0, ...jpg.subarray(2)]);
    expect(jpegOrientation(tem)).toBe(6);
  });

  it('ignores an orientation tag of the wrong type or count', async () => {
    const jpg = new Uint8Array(withOrientation(await codecs.encodeJpeg(photo(40, 20), 80), 6));
    // The big-endian entry: tag 01 12, type 00 03, count 00 00 00 01.
    const at = jpg.findIndex((_, i) => jpg[i] === 0x01 && jpg[i + 1] === 0x12 && jpg[i + 2] === 0 && jpg[i + 3] === 3);
    expect(at).toBeGreaterThan(0);
    const long = jpg.slice();
    long[at + 3] = 4;
    expect(jpegOrientation(long)).toBe(1);
    const two = jpg.slice();
    two[at + 7] = 2;
    expect(jpegOrientation(two)).toBe(1);
  });
});
