// Resize image: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { plan, readOptions, resizeImage, type ResizeOptions } from '../../src/tools/resize-image/resize.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeJpeg, decodePng, decodeWebp, decoder, errorOf, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<ResizeOptions> = {}): ResizeOptions => ({ size: { percent: 50 }, format: 'same', quality: 85, maxBytes: 0, ...o });
const jpg = async (w: number, h: number, q = 92) => buf(await codecs.encodeJpeg(photo(w, h), q));

describe('Resize image: sizes', () => {
  it('fit inside keeps the shape and stays within the box', () => {
    expect(plan({ width: 4000, height: 3000 }, { width: 1200, height: 1200, fit: 'contain' })).toMatchObject({ width: 1200, height: 900 });
    expect(plan({ width: 3000, height: 4000 }, { width: 1200, height: 1200, fit: 'contain' })).toMatchObject({ width: 900, height: 1200 });
  });

  it('fill exactly gives the exact size, trimming the middle out of the original', () => {
    const p = plan({ width: 4000, height: 3000 }, { width: 413, height: 531, fit: 'cover' });
    expect([p.width, p.height]).toEqual([413, 531]);
    // Uses the full height and the middle of the width, in the box's shape.
    expect(p.crop.height).toBe(3000);
    expect(p.crop.width / p.crop.height).toBeCloseTo(413 / 531, 2);
    expect(p.crop.x).toBe(Math.floor((4000 - p.crop.width) / 2));
    expect(p.crop.y).toBe(0);
  });

  it('stretch and percentage', () => {
    expect(plan({ width: 400, height: 300 }, { width: 100, height: 100, fit: 'stretch' })).toMatchObject({ width: 100, height: 100 });
    expect(plan({ width: 401, height: 301 }, { percent: 50 })).toMatchObject({ width: 201, height: 151 });
    expect(plan({ width: 3, height: 3 }, { percent: 1 })).toMatchObject({ width: 1, height: 1 });
  });

  it('reads and clamps the page options, with presets', () => {
    expect(readOptions({ by: 'preset', preset: 'photo-2x2', limit: 'kb', maxKb: 50, format: 'jpeg' })).toMatchObject({
      size: { width: 600, height: 600, fit: 'cover' },
      maxBytes: 50_000,
      format: 'jpeg',
    });
    expect(readOptions({ by: 'preset', preset: 'nonsense' }).size).toMatchObject({ width: 413, height: 531 });
    expect(readOptions({ by: 'percent', percent: 9_999 }).size).toEqual({ percent: 400 });
    expect(readOptions({ by: 'pixels', width: -5, height: 'x', fit: 'odd' })).toMatchObject({ size: { width: 1200, height: 1200, fit: 'contain' }, maxBytes: 0, format: 'same' });
  });
});

describe('Resize image: files', () => {
  it('halves a JPG: still a JPG, half the width and height', async () => {
    const r = await resizeImage({ name: 'वेतन ₹.jpg', bytes: await jpg(800, 600) }, 1, opts(), deps);
    expect(r.file).toMatchObject({ ext: 'jpg', from: 1, type: 'image/jpeg' });
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([400, 300]);
  });

  it('makes a 35 × 45 mm photo at exactly 413 × 531 pixels', async () => {
    const r = await resizeImage({ name: 'me.jpg', bytes: await jpg(1200, 900) }, 0, opts({ size: { width: 413, height: 531, fit: 'cover' } }), deps);
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([413, 531]);
  });

  it('fill exactly keeps the middle: the centre colour stays where it was', async () => {
    // Left third red, middle third green, right third blue.
    const px = photo(300, 100);
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 300; x++) {
        const i = (y * 300 + x) * 4;
        px.data.set(x < 100 ? [255, 0, 0, 255] : x < 200 ? [0, 255, 0, 255] : [0, 0, 255, 255], i);
      }
    }
    const r = await resizeImage({ name: 'flag.png', bytes: storedPng(px) }, 0, opts({ size: { width: 50, height: 50, fit: 'cover' } }), deps);
    const out = await decodePng(r.file.bytes);
    expect([out.width, out.height]).toEqual([50, 50]);
    expect(rgbAt(out, 25, 25)).toEqual([0, 255, 0]);
    expect(rgbAt(out, 0, 25)).toEqual([0, 255, 0]);
  });

  it('a PNG stays PNG with its transparency; WebP can be chosen instead', async () => {
    const input = storedPng(photo(200, 100, true));
    const png = await decodePng((await resizeImage({ name: 'logo.png', bytes: input }, 0, opts(), deps)).file.bytes);
    expect([png.width, png.height]).toEqual([100, 50]);
    expect(png.data[(25 * 100 + 5) * 4 + 3]).toBe(0);
    expect(png.data[(25 * 100 + 90) * 4 + 3]).toBe(255);
    const r = await resizeImage({ name: 'logo.png', bytes: input }, 0, opts({ format: 'webp' }), deps);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('webp');
    expect((await decodeWebp(r.file.bytes)).width).toBe(100);
  });

  it('with a size limit, the file comes out under it', async () => {
    const r = await resizeImage({ name: 'form.jpg', bytes: await jpg(1600, 1200, 95) }, 0, opts({ size: { width: 800, height: 800, fit: 'contain' }, maxBytes: 40_000 }), deps);
    expect(r.file.bytes.byteLength).toBeLessThanOrEqual(40_000);
    expect(r.missedTarget).toBe(false);
    expect((await decodeJpeg(r.file.bytes)).width).toBe(800);
  });

  it('says when the size limit could not be reached', async () => {
    const r = await resizeImage({ name: 'big.png', bytes: storedPng(photo(400, 400)) }, 0, opts({ size: { percent: 100 }, maxBytes: 5_000 }), deps);
    expect(r.missedTarget).toBe(true);
  });

  it('refuses a result with too many pixels, and huge originals before decoding', async () => {
    // 1,800 x 1,800 at 400% would be 7,200 x 7,200: 51.8 million pixels, just past the 51 million limit. (A 4,000-pixel
    // photo took over 5 seconds to make on a slow CI runner.)
    expect(await errorOf(resizeImage({ name: 'a.jpg', bytes: await jpg(1800, 1800, 50) }, 3, opts({ size: { percent: 400 } }), deps))).toBe('too-complex@3');
    let decoded = false;
    const watching = { decode: async () => ((decoded = true), photo(1, 1)) };
    const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
    expect(await errorOf(resizeImage({ name: 'huge.png', bytes: buf(huge.bytes) }, 2, opts(), { codecs, decoder: watching }))).toBe('too-complex@2');
    expect(decoded).toBe(false);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(resizeImage({ name: f.name, bytes: buf(f.bytes) }, 1, opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
