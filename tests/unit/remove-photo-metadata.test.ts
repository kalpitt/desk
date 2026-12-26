// Remove photo metadata: real outcomes. Findings match what was written, the cleaned file holds none of it,
// and the pixels decode exactly the same. Every photo and every EXIF value is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { lines } from '../../src/tools/remove-photo-metadata/report.ts';
import { stripMetadata } from '../../src/tools/remove-photo-metadata/strip.ts';
import { jpegOrientation } from '../../src/shell/jpeg-orientation.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decodePng, decodeWebp, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const tiff = makeExif({
  orientation: 6,
  make: 'Testcam',
  model: 'Testcam Z9',
  date: '2026:03:14 10:22:01',
  serial: 'SN-000123',
  owner: 'A. Tester',
  lat: [12, 58, 17.76, 'N'],
  lon: [77, 35, 40.56, 'E'],
});
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));

describe('Remove photo metadata: files', () => {
  it('a JPG loses its EXIF, XMP and comment, keeps its orientation, and the pixels are the same', async () => {
    const plain = await codecs.encodeJpeg(photo(120, 80), 85);
    const input = jpegWithMetadata(plain, tiff);
    const r = stripMetadata(buf(input), 0);
    expect(r.kind).toBe('jpeg');
    for (const s of ['Testcam', 'SN-000123', 'A. Tester', '2026:03:14', 'xmpmeta', 'made by a test']) expect(has(r.bytes, s), s).toBe(false);
    expect(r.report.other).toEqual(['editing details (XMP)', 'a comment']);
    expect(jpegOrientation(buf(r.bytes))).toBe(6);
    const before = await decodeJpeg(buf(plain));
    const after = await decodeJpeg(buf(r.bytes));
    expect(Buffer.from(after.data.buffer).equals(Buffer.from(before.data.buffer))).toBe(true);
  });

  it('never says "no hidden data found" when it took out fields it has no name for', () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    // One field: ImageDescription, "Hi".
    const title = new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x0e, 0, 2, 0, 0, 0, 3, 0x48, 0x69, 0, 0, 0, 0, 0, 0]);
    const cleaned = stripMetadata(buf(jpegWithMetadata(jpg, title, false)), 0);
    expect(lines('a.jpg', cleaned.report)).toEqual(['a.jpg: removed', '  Also: other details written by the camera or an editor (EXIF)']);
    // Cleaning it again finds nothing, and neither does a photo that only says which way up it goes.
    expect(lines('a.jpg', stripMetadata(buf(cleaned.bytes), 0).report)).toEqual(['a.jpg: no hidden data found.']);
    expect(stripMetadata(buf(jpegWithMetadata(jpg, makeExif({ orientation: 6 }), false)), 0).report.unnamed).toBeUndefined();
  });

  it('a PNG loses its text notes and EXIF but keeps transparency and pixels', async () => {
    const png = new Uint8Array(storedPng(photo(40, 30, true)));
    // Insert a tEXt chunk after IHDR (8 + 25 bytes).
    const text = new TextEncoder().encode('Author\0A. Tester');
    const chunk = new Uint8Array(12 + text.length);
    new DataView(chunk.buffer).setUint32(0, text.length);
    chunk.set(new TextEncoder().encode('tEXt'), 4);
    chunk.set(text, 8);
    const input = new Uint8Array([...png.subarray(0, 33), ...chunk, ...png.subarray(33)]);
    const r = stripMetadata(buf(input), 0);
    expect(has(r.bytes, 'A. Tester')).toBe(false);
    expect(r.report.other).toEqual(['text: Author: A. Tester']);
    expect(Buffer.from((await decodePng(buf(r.bytes))).data.buffer).equals(Buffer.from((await decodePng(buf(png))).data.buffer))).toBe(true);
  });

  it('a WebP loses its EXIF chunk and still decodes the same', async () => {
    const still = await codecs.encodeWebp(photo(32, 32), 80);
    // Rebuild as an extended WebP: VP8X (EXIF flag) + the image chunk + EXIF.
    const vp8x = [0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0x08, 0, 0, 0, 31, 0, 0, 31, 0, 0];
    const exifLen = tiff.length;
    const exif = [0x45, 0x58, 0x49, 0x46, exifLen & 255, exifLen >> 8, 0, 0, ...tiff, ...(exifLen & 1 ? [0] : [])];
    const body = [...new TextEncoder().encode('WEBP'), ...vp8x, ...still.subarray(12), ...exif];
    const input = new Uint8Array([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...body]);
    new DataView(input.buffer).setUint32(4, body.length, true);
    const r = stripMetadata(buf(input), 0);
    expect(sniff(r.bytes)).toBe('webp');
    expect(has(r.bytes, 'Testcam')).toBe(false);
    expect(r.report.camera).toBe('Testcam Z9');
    const before = await decodeWebp(buf(still));
    const after = await decodeWebp(buf(r.bytes));
    expect(Buffer.from(after.data.buffer).equals(Buffer.from(before.data.buffer))).toBe(true);
  });

  it('broken and hostile files get a code, never a crash', async () => {
    const plain = await codecs.encodeJpeg(photo(60, 40), 85);
    for (const cut of [1, 3, 20, 200]) expect(await errorOf(Promise.resolve().then(() => stripMetadata(buf(plain.subarray(0, cut)), 2)))).toMatch(/^(damaged|wrong-type)@2$/);
    for (const f of hostileFiles()) {
      const code = await errorOf(Promise.resolve().then(() => stripMetadata(buf(f.bytes), 1)));
      // Only huge.png is a picture: its data is copied, never decoded, so its size does not matter here.
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'ok' : 'wrong-type@1');
    }
  });
});
