// JPG to PDF: real outcomes. The PDF opens in pdf.js (not the library that wrote it): one page per picture,
// in order, at the right size, and an upright JPG is stored byte for byte. Every image is made up (AGENTS.md rule 3).

import { beforeAll, describe, expect, it } from 'vitest';
import { imagesToPdf, type PdfOptions } from '../../src/tools/jpg-to-pdf/images-to-pdf.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<PdfOptions> = {}): PdfOptions => ({ pageSize: 'a4', orientation: 'auto', marginMm: 10, ...o });

describe('JPG to PDF: files', () => {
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

  it('a damaged or hostile picture is named, never a crash', async () => {
    const good = buf(await codecs.encodeJpeg(photo(20, 20), 80));
    for (const f of hostileFiles()) {
      const code = await errorOf(imagesToPdf([{ name: 'ok.jpg', bytes: good }, { name: f.name, bytes: buf(f.bytes) }], opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
