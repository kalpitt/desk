// WebP to JPG: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { convertImage, parseColour, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeJpeg, decoder, difference, errorOf, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<ConvertOptions> = {}): ConvertOptions => ({ quality: 90, background: [255, 255, 255], ...o });
const webp = async (px: Pixels, q = 90) => buf(await codecs.encodeWebp(px, q));

describe('WebP to JPG', () => {
  it('turns a WebP photo into a JPG of the same size that looks the same', async () => {
    const px = photo(640, 480);
    const input = await webp(px, 95);
    const r = await convertImage({ name: 'वेतन ₹ photo.webp', bytes: input }, 3, 'jpeg', opts(), deps);
    expect(r.file).toMatchObject({ ext: 'jpg', from: 3, type: 'image/jpeg', before: input.byteLength });
    expect(r.firstFrameOnly).toBe(false);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('jpeg');
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([640, 480]);
    expect(difference(px, out)).toBeLessThan(6);
  });

  it('a lower quality gives a smaller JPG', async () => {
    const input = await webp(photo(400, 300), 95);
    const high = await convertImage({ name: 'a.webp', bytes: input }, 0, 'jpeg', opts({ quality: 95 }), deps);
    const low = await convertImage({ name: 'a.webp', bytes: input }, 0, 'jpeg', opts({ quality: 40 }), deps);
    expect(low.file.bytes.byteLength).toBeLessThan(high.file.bytes.byteLength * 0.6);
  });

  it('fills see-through parts with the chosen background colour and keeps the rest', async () => {
    const px = photo(200, 100, true); // left half fully see-through
    const r = await convertImage({ name: 'logo.webp', bytes: await webp(px, 100) }, 0, 'jpeg', opts({ background: parseColour('#003366') }), deps);
    const out = await decodeJpeg(r.file.bytes);
    const [red, green, blue] = rgbAt(out, 20, 50);
    expect(Math.abs(red - 0x00)).toBeLessThan(6);
    expect(Math.abs(green - 0x33)).toBeLessThan(6);
    expect(Math.abs(blue - 0x66)).toBeLessThan(6);
    // The opaque half looks like the original.
    const solid = rgbAt(px, 150, 50);
    rgbAt(out, 150, 50).forEach((v, c) => expect(Math.abs(v - (solid[c] as number))).toBeLessThan(20));
  });

  it('reads the background colour picker value, falling back to white', () => {
    expect(parseColour('#ff8000')).toEqual([255, 128, 0]);
    expect(parseColour('#FFFFFF')).toEqual([255, 255, 255]);
    expect(parseColour('red')).toEqual([255, 255, 255]);
    expect(parseColour('#12345')).toEqual([255, 255, 255]);
    expect(parseColour(7)).toEqual([255, 255, 255]);
  });

  it('says when an animated WebP was turned into its first frame', async () => {
    // A still WebP with the animation flag set in an extended header: the header says animated.
    const still = new Uint8Array(await webp(photo(32, 32)));
    const flagged = new Uint8Array([...still.subarray(0, 12), ...[0x56, 0x50, 0x38, 0x58], 10, 0, 0, 0, 0x02, 0, 0, 0, 31, 0, 0, 31, 0, 0, ...still.subarray(12)]);
    new DataView(flagged.buffer).setUint32(4, flagged.byteLength - 8, true);
    const firstFrame = { decode: async () => photo(32, 32) };
    const r = await convertImage({ name: 'moving.webp', bytes: buf(flagged) }, 0, 'jpeg', opts(), { codecs, decoder: firstFrame });
    expect(r.firstFrameOnly).toBe(true);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('jpeg');
  });

  it('refuses a picture too big in pixels from its header, before decoding it', async () => {
    let decoded = false;
    const watching = { decode: async () => ((decoded = true), photo(1, 1)) };
    const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
    expect(await errorOf(convertImage({ name: 'huge.png', bytes: buf(huge.bytes) }, 2, 'jpeg', opts(), { codecs, decoder: watching }))).toBe('too-complex@2');
    expect(decoded).toBe(false);
  });

  it('a cut-off WebP is reported as damaged, naming the file', async () => {
    const whole = new Uint8Array(await webp(photo(300, 200)));
    // Refused from the header, before any decoder sees it: Safari's decoder does not always reject a cut-off WebP.
    const never = { decode: async () => Promise.reject(new Error('the decoder should not be called')) };
    for (const cut of [40, 60, 200, whole.length - 1]) {
      expect(await errorOf(convertImage({ name: 'cut.webp', bytes: buf(whole.subarray(0, cut)) }, 1, 'jpeg', opts(), { codecs, decoder: never }))).toBe('damaged@1');
    }
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'jpeg', opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
