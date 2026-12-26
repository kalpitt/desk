// Add watermark to image: where the marks go, and each file's steps (checks, decoding, saving, metadata, hostile
// files) with a stand-in for the canvas. Drawing text and logos is checked in a real browser (tests/e2e).
// Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { markImage } from '../../src/tools/watermark-image/mark.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decoder, difference, errorOf, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

/** Stands in for the canvas: a solid red 16 x 16 mark in the top left corner. */
function redMark(px: Pixels): Pixels {
  const data = Uint8ClampedArray.from(px.data);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) data.set([255, 0, 0, 255], (y * px.width + x) * 4);
  return { data, width: px.width, height: px.height };
}

describe('marking one file', () => {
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
