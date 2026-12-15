// Add watermark to image: where the marks go, and each file's steps (checks, decoding, saving, metadata, hostile
// files) with a stand-in for the canvas. Drawing text and logos is checked in a real browser (tests/e2e).
// Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { layout, markWidth, TILE_ANGLE } from '../../src/tools/watermark-image/layout.ts';
import { markImage } from '../../src/tools/watermark-image/mark.ts';
import { outlineFor } from '../../src/tools/watermark-image/render.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decodePng, decodeWebp, decoder, difference, errorOf, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

/** Stands in for the canvas: a solid red 16 x 16 mark in the top left corner. */
function redMark(px: Pixels): Pixels {
  const data = Uint8ClampedArray.from(px.data);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) data.set([255, 0, 0, 255], (y * px.width + x) * 4);
  return { data, width: px.width, height: px.height };
}

describe('marking one file', () => {
  it('a PNG gets the mark and every other pixel stays exactly the same', async () => {
    const src = photo(80, 60);
    const r = await markImage({ bytes: storedPng(src) }, 0, redMark, deps);
    expect([r.ext, r.type]).toEqual(['png', 'image/png']);
    const out = (await decodePng(buf(r.bytes))) as unknown as Pixels;
    expect([out.width, out.height]).toEqual([80, 60]);
    expect(rgbAt(out, 8, 8)).toEqual([255, 0, 0]);
    expect(cropPixels(out, 16, 0, 64, 60).data).toEqual(cropPixels(src, 16, 0, 64, 60).data);
    expect(cropPixels(out, 0, 16, 80, 44).data).toEqual(cropPixels(src, 0, 16, 80, 44).data);
  });

  it('a JPG stays a JPG and loses its camera and place details', async () => {
    const tiff = makeExif({ make: 'Testcam', serial: 'SN-0001', lat: [12, 58, 1, 'N'], lon: [77, 35, 2, 'E'] });
    const src = photo(120, 90);
    const jpg = jpegWithMetadata(await codecs.encodeJpeg(src, 95), tiff);
    const r = await markImage({ bytes: buf(jpg) }, 0, redMark, deps);
    expect([r.ext, r.type]).toEqual(['jpg', 'image/jpeg']);
    const text = new TextDecoder('latin1').decode(r.bytes);
    for (const s of ['Exif', 'Testcam', 'SN-0001']) expect(text, s).not.toContain(s);
    const out = await decodeJpeg(buf(r.bytes));
    expect([out.width, out.height]).toEqual([120, 90]);
    const [red, g, b] = rgbAt(out, 6, 6);
    expect(red).toBeGreaterThan(200);
    expect(Math.max(g, b)).toBeLessThan(60);
    expect(difference(cropPixels(src, 40, 30, 80, 60), cropPixels(out as unknown as Pixels, 40, 30, 80, 60))).toBeLessThan(8);
  });

  it('a WebP stays a WebP that decodes, with the mark', async () => {
    const webp = await codecs.encodeWebp(photo(80, 60), 90, false);
    const r = await markImage({ bytes: buf(webp) }, 0, redMark, deps);
    expect([r.ext, r.type]).toEqual(['webp', 'image/webp']);
    const out = await decodeWebp(buf(r.bytes));
    expect([out.width, out.height]).toEqual([80, 60]);
    expect(rgbAt(out, 6, 6)[0]).toBeGreaterThan(200);
  });

  it('every hostile file gets a plain error before any drawing, never a crash', async () => {
    let drawn = 0;
    const count = (px: Pixels) => (drawn++, px);
    for (const f of hostileFiles()) {
      const code = await errorOf(markImage({ bytes: buf(f.bytes) }, 2, count, deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@2' : 'damaged@2');
    }
    expect(drawn).toBe(0);
  });
});

describe('placing one mark', () => {
  it('puts it in each corner and the middle, inside a small margin', () => {
    const [W, H, w, h] = [1000, 800, 200, 50];
    const m = 24; // 3% of 800
    expect(layout(W, H, w, h, 'center')).toEqual([{ x: 500, y: 400, angle: 0 }]);
    expect(layout(W, H, w, h, 'top-left')).toEqual([{ x: m + 100, y: m + 25, angle: 0 }]);
    expect(layout(W, H, w, h, 'bottom-right')).toEqual([{ x: W - m - 100, y: H - m - 25, angle: 0 }]);
    for (const place of ['top-right', 'bottom-left'] as const) {
      const [p] = layout(W, H, w, h, place);
      expect(p!.x - w / 2).toBeGreaterThanOrEqual(0);
      expect(p!.x + w / 2).toBeLessThanOrEqual(W);
    }
  });

  it('sizes the mark as a share of the picture width, within sensible bounds', () => {
    expect(markWidth(1000, 0.3)).toBe(300);
    expect(markWidth(1000, 5)).toBe(1000);
    expect(markWidth(1000, 0)).toBe(20);
  });
});

describe('repeating marks', () => {
  it('covers the whole picture: every point is close to a mark', () => {
    const [W, H, w, h] = [1200, 900, 240, 40];
    const marks = layout(W, H, w, h, 'tiled');
    expect(marks.length).toBeGreaterThan(8);
    for (const m of marks) expect(m.angle).toBe(TILE_ANGLE);
    for (let y = 0; y <= H; y += 100) {
      for (let x = 0; x <= W; x += 100) {
        const nearest = Math.min(...marks.map((m) => Math.hypot(m.x - x, m.y - y)));
        expect(nearest, `${x},${y}`).toBeLessThan(w * 1.2);
      }
    }
  });

  it('stays bounded for a tiny mark on a huge picture', () => {
    expect(layout(8000, 6000, 4, 2, 'tiled').length).toBeLessThanOrEqual(5_200);
  });
});

describe('outline colour', () => {
  it('is dark around light text and light around dark text', () => {
    expect(outlineFor('#ffffff')).toBe('#000000');
    expect(outlineFor('#ffd400')).toBe('#000000');
    expect(outlineFor('#000000')).toBe('#ffffff');
    expect(outlineFor('#c00000')).toBe('#ffffff');
  });
});
