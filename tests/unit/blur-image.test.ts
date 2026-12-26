// Blur or pixelate part of an image: real outcomes. Only the pixels inside the box change, the hidden area really
// loses its detail, the old pixels and the photo's metadata are not in the saved file, and an untouched box is
// refused. Outputs are decoded with jSquash's decoders. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { regionValue, type Rect } from '../../src/shell/region.ts';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { blockSize, blurRadius, hideImage } from '../../src/tools/blur-image/hide.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decodePng, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

/** Pixels outside the box are byte for byte the same. */
function outsideSame(a: Pixels, b: { data: ArrayLike<number>; width: number; height: number }, r: Rect): boolean {
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;
      const i = (y * a.width + x) * 4;
      for (let c = 0; c < 4; c++) if (a.data[i + c] !== b.data[i + c]) return false;
    }
  }
  return true;
}

/** How much neighbouring pixels differ inside the box: a measure of the detail left. */
function detail(px: Pixels, r: Rect): number {
  let sum = 0;
  let n = 0;
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x + 1; x < r.x + r.w; x++) {
      const i = (y * px.width + x) * 4;
      for (let c = 0; c < 3; c++) sum += Math.abs(px.data[i + c]! - px.data[i - 4 + c]!);
      n += 3;
    }
  }
  return sum / n;
}

/** Fine black and white stripes: the hardest detail to hide. */
function stripes(width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = i % 2 === 0 ? 0 : 255;
    data.set([v, v, v, 255], i * 4);
  }
  return { data, width, height };
}

describe('hiding pixels', () => {
  const r = { x: 10, y: 20, w: 60, h: 40 };

  it('sizes blocks and the blur from the short side, never too small for a line of text', () => {
    expect(blockSize(r)).toBe(8);
    expect(blockSize({ x: 0, y: 0, w: 400, h: 200 })).toBe(40);
    expect(blockSize({ x: 0, y: 0, w: 300, h: 12 })).toBe(8);
    expect(blurRadius({ x: 0, y: 0, w: 300, h: 12 })).toBe(6);
  });
});

describe('hideImage', () => {
  it('replaces the area of a PNG and keeps every other pixel exactly', async () => {
    const src = stripes(120, 90);
    const area = { x: 30, y: 20, w: 50, h: 40 };
    const r = await hideImage({ bytes: storedPng(src) }, 0, regionValue(area, 120, 90), 'pixelate', deps);
    expect(r.file.type).toBe('image/png');
    const out = await decodePng(r.file.bytes);
    expect(outsideSame(src, out as unknown as Pixels, area)).toBe(true);
    expect(detail(out as unknown as Pixels, area)).toBeLessThan(detail(src, area) / 4);
  });

  it('leaves the photo details and the old pixels out of a JPG', async () => {
    const src = photo(200, 150);
    const tiff = makeExif({ make: 'Testcam', model: 'Model 9', serial: 'SN-0001', owner: 'Test Owner', lat: [12, 58, 1, 'N'], lon: [77, 35, 2, 'E'] });
    const jpg = jpegWithMetadata(await codecs.encodeJpeg(src, 95), tiff);
    const area = { x: 50, y: 40, w: 80, h: 60 };
    const r = await hideImage({ bytes: buf(jpg) }, 0, regionValue(area, 200, 150), 'black', deps);
    const bytes = new Uint8Array(r.file.bytes);
    const text = new TextDecoder('latin1').decode(bytes);
    for (const s of ['Exif', 'Testcam', 'SN-0001', 'Test Owner', 'xmpmeta', 'made by a test']) expect(text, s).not.toContain(s);
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([200, 150]);
    // The middle of the box is black (JPEG may soften only its edges); far outside it, the photo is unchanged.
    const mid = ((40 + 30) * 200 + 50 + 40) * 4;
    expect(Math.max(out.data[mid]!, out.data[mid + 1]!, out.data[mid + 2]!)).toBeLessThan(10);
    expect(difference(cropPixels(src, 0, 0, 40, 30), cropPixels(out as unknown as Pixels, 0, 0, 40, 30))).toBeLessThan(8);
  });

  it('every hostile file gets a plain error, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(hideImage({ bytes: buf(f.bytes) }, 0, '10,10,30,30,80,60', 'blur', deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@0' : 'damaged@0');
    }
  });
});
