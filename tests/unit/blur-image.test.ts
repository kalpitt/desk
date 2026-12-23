// Blur or pixelate part of an image: real outcomes. Only the pixels inside the box change, the hidden area really
// loses its detail, the old pixels and the photo's metadata are not in the saved file, and an untouched box is
// refused. Outputs are decoded with jSquash's decoders. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { regionValue, type Rect } from '../../src/shell/region.ts';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { blackOut, blockSize, blur, blurRadius, hideImage, pixelate } from '../../src/tools/blur-image/hide.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decodePng, decodeWebp, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

const copy = (px: Pixels): Pixels => ({ data: Uint8ClampedArray.from(px.data), width: px.width, height: px.height });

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

  it('pixelate: every block is one flat colour, the average of its pixels; nothing outside changes', () => {
    const src = photo(100, 80);
    const px = copy(src);
    pixelate(px, r, 8);
    expect(outsideSame(src, px, r)).toBe(true);
    // The first block's colour is the rounded average of the first 8 by 8 source pixels.
    const block = cropPixels(src, 10, 20, 8, 8);
    const avg = [0, 1, 2].map((c) => {
      let s = 0;
      for (let i = c; i < block.data.length; i += 4) s += block.data[i]!;
      return Math.round(s / 64);
    });
    const i = (20 * 100 + 10) * 4;
    expect([px.data[i], px.data[i + 1], px.data[i + 2]]).toEqual(avg);
    expect(cropPixels(px, 10, 20, 8, 8).data.every((v, k) => v === px.data[i + (k % 4)])).toBe(true);
  });

  it('blur: fine stripes become flat grey; nothing outside changes', () => {
    const src = stripes(100, 80);
    const px = copy(src);
    blur(px, r, 6);
    expect(outsideSame(src, px, r)).toBe(true);
    expect(detail(src, r)).toBeGreaterThan(200);
    expect(detail(px, r)).toBeLessThan(2);
  });

  it('see-through edges: the colour stored under clear pixels never bleeds into the visible part', () => {
    // Left half clear, but with bright green stored under it, as some editors leave behind. Right half solid red.
    const data = new Uint8ClampedArray(100 * 80 * 4);
    for (let i = 0; i < 100 * 80; i++) data.set(i % 100 < 45 ? [0, 255, 0, 0] : [200, 0, 0, 255], i * 4);
    const src: Pixels = { data, width: 100, height: 80 };
    const hiders = { pixelate: (px: Pixels) => pixelate(px, r, 8), blur: (px: Pixels) => blur(px, r, 6) };
    for (const [name, hide] of Object.entries(hiders)) {
      const px = copy(src);
      hide(px);
      expect(outsideSame(src, px, r), name).toBe(true);
      const inside = cropPixels(px, r.x, r.y, r.w, r.h).data;
      let edge = 0;
      for (let i = 0; i < inside.length; i += 4) {
        const alpha = inside[i + 3]!;
        if (alpha > 0) expect([inside[i], inside[i + 1], inside[i + 2]], name).toEqual([200, 0, 0]);
        if (alpha > 0 && alpha < 255) edge++;
      }
      // The edge itself is still softened.
      expect(edge, name).toBeGreaterThan(0);
    }
  });

  it('black box: solid, opaque black', () => {
    const src = photo(100, 80, true);
    const px = copy(src);
    blackOut(px, r);
    expect(outsideSame(src, px, r)).toBe(true);
    const inside = cropPixels(px, r.x, r.y, r.w, r.h).data;
    expect(inside.every((v, k) => v === (k % 4 === 3 ? 255 : 0))).toBe(true);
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

  it('keeps a WebP a WebP', async () => {
    const src = stripes(80, 60);
    const webp = await codecs.encodeWebp(src, 95, false);
    const box = { x: 10, y: 10, w: 30, h: 30 };
    const r = await hideImage({ bytes: buf(webp) }, 0, regionValue(box, 80, 60), 'blur', deps);
    expect(r.file.ext).toBe('webp');
    expect(r.file.type).toBe('image/webp');
    // A real WebP that decodes, the same size, blurred inside the box and close to the photo far outside it.
    const out = await decodeWebp(r.file.bytes);
    expect([out.width, out.height]).toEqual([80, 60]);
    expect(detail(src, box)).toBeGreaterThan(50);
    expect(detail(out as unknown as Pixels, box)).toBeLessThan(detail(src, box) / 3);
    expect(difference(cropPixels(src, 50, 40, 30, 20), cropPixels(out as unknown as Pixels, 50, 40, 30, 20))).toBeLessThan(10);
  });

  it('refuses an untouched box, which would hide the whole picture', async () => {
    const png = storedPng(photo(40, 30));
    for (const area of ['', '0,0,80,60,80,60', 'nonsense']) {
      expect(await errorOf(hideImage({ bytes: png }, 0, area, 'pixelate', deps)), area).toBe('no-area@undefined');
    }
  });

  it('every hostile file gets a plain error, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(hideImage({ bytes: buf(f.bytes) }, 0, '10,10,30,30,80,60', 'blur', deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@0' : 'damaged@0');
    }
  });

  it('refuses a file that is not a picture', async () => {
    expect(await errorOf(hideImage({ bytes: buf(new TextEncoder().encode('not a picture at all')) }, 0, '', 'blur', deps))).toBe('damaged@0');
  });
});

/** A still WebP whose extended header says it is animated, as a moving WebP's would. */
async function flaggedWebp(w: number, h: number): Promise<ArrayBuffer> {
  const still = await codecs.encodeWebp(photo(w, h), 80);
  const vp8x = [0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0x02, 0, 0, 0, (w - 1) & 255, (w - 1) >> 8, 0, (h - 1) & 255, (h - 1) >> 8, 0];
  const out = new Uint8Array([...still.subarray(0, 12), ...vp8x, ...still.subarray(12)]);
  new DataView(out.buffer).setUint32(4, out.byteLength - 8, true);
  return buf(out);
}
const firstFrame = (w: number, h: number) => ({ decode: async () => photo(w, h) });

describe('hideImage: moving pictures', () => {
  it('says when an animated picture keeps only its first frame, and not for a still one', async () => {
    const area = regionValue({ x: 10, y: 10, w: 30, h: 30 }, 80, 60);
    const moving = await hideImage({ bytes: await flaggedWebp(80, 60) }, 0, area, 'black', { codecs, decoder: firstFrame(80, 60) });
    expect(moving.firstFrameOnly).toBe(true);
    const still = await hideImage({ bytes: storedPng(photo(80, 60)) }, 0, area, 'black', deps);
    expect(still.firstFrameOnly).toBe(false);
  });
});
