// Rotate and flip image: real outcomes. Turned pixels are exact; JPG photos turned by their orientation number keep
// every other byte; outputs are decoded with jSquash's decoders, not the encoders that wrote them.
// Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegOrientation } from '../../src/tools/jpg-to-pdf/orientation.ts';
import { setJpegOrientation } from '../../src/tools/rotate-image/jpeg-tag.ts';
import { combine, orientPixels, turnPixels, type Turn } from '../../src/tools/rotate-image/orient.ts';
import { isLosslessWebp } from '../../src/tools/compress-image/save.ts';
import { rotateImage } from '../../src/tools/rotate-image/rotate.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decodePng, decodeWebp, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const TURNS: Turn[] = ['cw', 'ccw', 'half', 'mirror', 'flip'];
const deps = { codecs, decoder };

/** A 3 x 2 picture whose pixels are numbered 1 to 6 in their red channel. */
function numbered() {
  const data = new Uint8ClampedArray(6 * 4);
  for (let i = 0; i < 6; i++) data.set([i + 1, 0, 0, 255], i * 4);
  return { data, width: 3, height: 2 };
}
const reds = (px: { data: ArrayLike<number>; width: number; height: number }) => Array.from({ length: px.width * px.height }, (_, i) => px.data[i * 4]);

describe('turning pixels', () => {
  it('moves every pixel to the right place', () => {
    // 1 2 3      quarter turn clockwise:  4 1
    // 4 5 6                               5 2
    //                                     6 3
    const cw = turnPixels(numbered(), 'cw');
    expect([cw.width, cw.height]).toEqual([2, 3]);
    expect(reds(cw)).toEqual([4, 1, 5, 2, 6, 3]);
    expect(reds(turnPixels(numbered(), 'ccw'))).toEqual([3, 6, 2, 5, 1, 4]);
    expect(reds(turnPixels(numbered(), 'half'))).toEqual([6, 5, 4, 3, 2, 1]);
    expect(reds(turnPixels(numbered(), 'mirror'))).toEqual([3, 2, 1, 6, 5, 4]);
    expect(reds(turnPixels(numbered(), 'flip'))).toEqual([4, 5, 6, 1, 2, 3]);
  });

  it('combining a turn with any orientation shows the same picture as turning the shown picture', () => {
    const px = numbered();
    for (let o = 1; o <= 8; o++) {
      for (const t of TURNS) {
        const expected = turnPixels(orientPixels(px, o), t);
        const got = orientPixels(px, combine(o, t));
        expect([got.width, got.height, ...reds(got)], `orientation ${o}, ${t}`).toEqual([expected.width, expected.height, ...reds(expected)]);
      }
    }
    expect(combine(1, 'cw')).toBe(6);
    expect(combine(6, 'ccw')).toBe(1);
    expect(combine(6, 'cw')).toBe(3);
    expect(combine(2, 'mirror')).toBe(1);
  });
});

describe('JPG photos at full quality', () => {
  it('changes only the orientation number, every other byte stays', async () => {
    const jpg = jpegWithMetadata(await codecs.encodeJpeg(photo(64, 48), 85), makeExif({ orientation: 6, make: 'Testcam' }));
    const r = await rotateImage({ bytes: buf(jpg) }, 0, { turn: 'cw', keepQuality: true }, deps);
    expect(r.bySetting).toBe(true);
    const out = new Uint8Array(r.file.bytes);
    expect(jpegOrientation(r.file.bytes)).toBe(3);
    expect(out.length).toBe(jpg.length);
    let changed = 0;
    for (let i = 0; i < jpg.length; i++) if (out[i] !== jpg[i]) changed++;
    expect(changed).toBe(1); // the low byte of the number (6 -> 3)
    // No size comparison, so ToolShell does not call the turned photo "unchanged".
    expect(r.file.before).toBeUndefined();
  });

  it('adds a small EXIF block to a JPG without one, and the picture data stays the same', async () => {
    const jpg = await codecs.encodeJpeg(photo(64, 48), 85);
    expect(jpegOrientation(buf(jpg))).toBe(1);
    const out = setJpegOrientation(jpg, 8, 0);
    expect(jpegOrientation(buf(out))).toBe(8);
    expect(Buffer.from(out).includes(Buffer.from(jpg.subarray(2)))).toBe(true);
    const img = await decodeJpeg(buf(out));
    expect([img.width, img.height]).toEqual([64, 48]);
  });
});

describe('saving the pixels again', () => {
  it('PNG is exact, with width and height swapped', async () => {
    const px = photo(40, 30, true);
    const r = await rotateImage({ bytes: storedPng(px) }, 0, { turn: 'cw', keepQuality: true }, deps);
    const img = await decodePng(r.file.bytes);
    expect([img.width, img.height]).toEqual([30, 40]);
    expect(difference(turnPixels(px, 'cw'), img)).toBe(0);
    expect(r.file.ext).toBe('png');
  });

  it('a lossless WebP stays lossless and exact, a lossy one is saved at high quality', async () => {
    const px = photo(40, 30);
    const lossless = await codecs.encodeWebp(px, 90, true);
    expect(isLosslessWebp(lossless)).toBe(true);
    const r = await rotateImage({ bytes: buf(lossless) }, 0, { turn: 'mirror', keepQuality: true }, deps);
    expect(isLosslessWebp(new Uint8Array(r.file.bytes))).toBe(true);
    expect(difference(turnPixels(px, 'mirror'), await decodeWebp(r.file.bytes))).toBe(0);

    const lossy = await codecs.encodeWebp(px, 80);
    expect(isLosslessWebp(lossy)).toBe(false);
    const r2 = await rotateImage({ bytes: buf(lossy) }, 0, { turn: 'half', keepQuality: true }, deps);
    expect(isLosslessWebp(new Uint8Array(r2.file.bytes))).toBe(false);
    expect(difference(turnPixels(await decodeWebp(buf(lossy)), 'half'), await decodeWebp(r2.file.bytes))).toBeLessThan(6);
  });

  it('"turn the pixels too" saves a JPG turned, with no orientation left to apply', async () => {
    const px = photo(64, 48);
    const jpg = jpegWithMetadata(await codecs.encodeJpeg(px, 90), makeExif({ orientation: 1, make: 'Testcam' }));
    const r = await rotateImage({ bytes: buf(jpg) }, 0, { turn: 'ccw', keepQuality: false }, deps);
    expect(r.bySetting).toBe(false);
    expect(jpegOrientation(r.file.bytes)).toBe(1);
    const img = await decodeJpeg(r.file.bytes);
    expect([img.width, img.height]).toEqual([48, 64]);
    expect(difference(turnPixels(px, 'ccw'), img)).toBeLessThan(8);
  });
});

describe('refusing bad files', () => {
  it('every hostile file gets a plain error', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(rotateImage({ bytes: buf(f.bytes) }, 0, { turn: 'cw', keepQuality: true }, deps));
      expect(['damaged@0', 'too-complex@0'], f.name).toContain(code);
    }
  });
});
