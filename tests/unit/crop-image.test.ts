// Crop image and the area picker's maths: real outcomes. Cropped pixels are exact for PNG, the box never leaves the
// picture and keeps its shape, and sideways phone photos are cropped as they are seen. Outputs are decoded with
// jSquash's decoders. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { clampRect, fitRatio, moveRect, parseRatio, parseRegion, regionValue, resizeRect } from '../../src/shell/region.ts';
import { cropImage, cropPixels } from '../../src/tools/crop-image/crop.ts';
import { buf, codecs, decodeJpeg, decodePng, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

describe('the area picker', () => {
  it('reads shapes', () => {
    expect(parseRatio('16:9')).toBeCloseTo(16 / 9);
    expect(parseRatio('35:45')).toBeCloseTo(35 / 45);
    expect(parseRatio('free')).toBeNull();
    expect(parseRatio('0:5')).toBeNull();
    expect(parseRatio(undefined)).toBeNull();
  });

  it('keeps the box inside the picture, in whole pixels, at least 1 by 1', () => {
    expect(clampRect({ x: -5, y: 90, w: 30.6, h: 50 }, 100, 100)).toEqual({ x: 0, y: 50, w: 31, h: 50 });
    expect(clampRect({ x: 10, y: 10, w: 0, h: -3 }, 100, 100)).toEqual({ x: 10, y: 10, w: 1, h: 1 });
    expect(moveRect({ x: 0, y: 0, w: 50, h: 50 }, 80, -20, 100, 100)).toEqual({ x: 50, y: 0, w: 50, h: 50 });
  });

  it('starts a shaped box as the largest one that fits, centred', () => {
    expect(fitRatio({ x: 0, y: 0, w: 400, h: 300 }, 1, 400, 300)).toEqual({ x: 50, y: 0, w: 300, h: 300 });
    expect(fitRatio({ x: 0, y: 0, w: 400, h: 300 }, 16 / 9, 400, 300)).toEqual({ x: 0, y: 38, w: 400, h: 225 });
    expect(fitRatio({ x: 0, y: 0, w: 400, h: 300 }, null, 400, 300)).toEqual({ x: 0, y: 0, w: 400, h: 300 });
  });

  it('resizes from a corner, keeping the opposite corner and the shape', () => {
    const r = { x: 100, y: 100, w: 100, h: 100 };
    expect(resizeRect(r, 'se', 50, 10, null, 400, 300)).toEqual({ x: 100, y: 100, w: 150, h: 110 });
    expect(resizeRect(r, 'nw', -50, -20, null, 400, 300)).toEqual({ x: 50, y: 80, w: 150, h: 120 });
    // Square: the width leads.
    expect(resizeRect(r, 'se', 50, 0, 1, 400, 300)).toEqual({ x: 100, y: 100, w: 150, h: 150 });
    // Stops at the picture's edge, still square.
    expect(resizeRect(r, 'se', 1000, 0, 1, 400, 300)).toEqual({ x: 100, y: 100, w: 200, h: 200 });
  });

  it('turns the box into the worker\'s value and back, and treats the whole picture as nothing to cut', () => {
    expect(regionValue({ x: 0, y: 0, w: 400, h: 300 }, 400, 300)).toBe('');
    expect(regionValue({ x: 5, y: 6, w: 7, h: 8 }, 400, 300)).toBe('5,6,7,8,400,300');
    expect(parseRegion('5,6,7,8,400,300', 400, 300)).toEqual({ x: 5, y: 6, w: 7, h: 8 });
    expect(parseRegion('390,290,50,50,400,300', 400, 300)).toEqual({ x: 390, y: 290, w: 10, h: 10 });
    // A box drawn on a picture of another size is scaled to this one.
    expect(parseRegion('10,20,100,50,200,150', 400, 300)).toEqual({ x: 20, y: 40, w: 200, h: 100 });
    expect(parseRegion('', 400, 300)).toBeNull();
    expect(parseRegion('5,6,7,8', 400, 300)).toBeNull();
    expect(parseRegion('a,b,c,d,e,f', 400, 300)).toBeNull();
    expect(parseRegion('500,0,10,10,400,300', 400, 300)).toBeNull();
  });
});

describe('cropImage', () => {
  it('copies the area of a PNG exactly', async () => {
    const src = photo(120, 80);
    const r = await cropImage({ bytes: storedPng(src) }, 0, '10,20,50,30,120,80', deps);
    expect([r.width, r.height, r.unchanged]).toEqual([50, 30, false]);
    expect(r.file.type).toBe('image/png');
    const out = await decodePng(r.file.bytes);
    expect(difference(cropPixels(src, 10, 20, 50, 30), out)).toBe(0);
  });

  it('keeps a JPG a JPG, close to the original pixels', async () => {
    const src = photo(200, 150);
    const jpg = await codecs.encodeJpeg(src, 95);
    const r = await cropImage({ bytes: buf(jpg) }, 0, '40,30,100,80,200,150', deps);
    expect(r.file.ext).toBe('jpg');
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([100, 80]);
    expect(difference(cropPixels(src, 40, 30, 100, 80), out)).toBeLessThan(8);
  });

  // Sideways phone photos are checked in the browser test: only the browser's decoder applies the orientation tag.

  it('gives the original back when the area is the whole picture or empty', async () => {
    const png = storedPng(photo(40, 30));
    for (const area of ['', '0,0,40,30,40,30', '0,0,40,30', 'nonsense']) {
      const r = await cropImage({ bytes: png }, 0, area, deps);
      expect(r.unchanged).toBe(true);
      expect(r.file.bytes).toBe(png);
    }
  });

  it('every hostile file gets a plain error, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(cropImage({ bytes: buf(f.bytes) }, 0, '10,10,30,30,80,60', deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@0' : 'damaged@0');
    }
  });

  it('refuses a file that is not a picture', async () => {
    expect(await errorOf(cropImage({ bytes: buf(new TextEncoder().encode('not a picture at all')) }, 0, '', deps))).toBe('damaged@0');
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

describe('cropImage: moving pictures', () => {
  it('says when an animated picture keeps only its first frame', async () => {
    const r = await cropImage({ bytes: await flaggedWebp(80, 60) }, 0, '10,10,30,30,80,60', { codecs, decoder: firstFrame(80, 60) });
    expect([r.width, r.height, r.firstFrameOnly]).toEqual([30, 30, true]);
  });

  it('an animated picture cropped to the whole picture comes back as it was, moving', async () => {
    const bytes = await flaggedWebp(80, 60);
    const r = await cropImage({ bytes }, 0, '0,0,80,60,80,60', { codecs, decoder: firstFrame(80, 60) });
    expect([r.unchanged, r.firstFrameOnly]).toEqual([true, false]);
    expect(new Uint8Array(r.file.bytes)).toEqual(new Uint8Array(bytes));
  });

  it('a still picture is not marked', async () => {
    const r = await cropImage({ bytes: storedPng(photo(80, 60)) }, 0, '10,10,30,30,80,60', deps);
    expect(r.firstFrameOnly).toBe(false);
  });
});
