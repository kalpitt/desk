// PNG to JPG: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { convertImage, parseColour, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeJpeg, decoder, difference, errorOf, initDecoders, rgbAt } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<ConvertOptions> = {}): ConvertOptions => ({ quality: 90, background: [255, 255, 255], ...o });

describe('PNG to JPG', () => {
  it('makes a PNG photo several times smaller, same size in pixels, looking the same', async () => {
    const px = photo(640, 480);
    const input = storedPng(px);
    const r = await convertImage({ name: 'स्क्रीन.png', bytes: input }, 0, 'jpeg', opts(), deps);
    expect(r.file).toMatchObject({ ext: 'jpg', from: 0, type: 'image/jpeg', before: input.byteLength });
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength / 4);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('jpeg');
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([640, 480]);
    expect(difference(px, out)).toBeLessThan(6);
  });

  it('a picture longer than the JPG encoder can store is refused by name; one that just fits is converted', async () => {
    const fits = await convertImage({ name: 'long.png', bytes: storedPng(photo(8, 65_500)) }, 0, 'jpeg', opts(), deps);
    const out = await decodeJpeg(fits.file.bytes);
    expect([out.width, out.height]).toEqual([8, 65_500]);
    expect(await errorOf(convertImage({ name: 'longer.png', bytes: storedPng(photo(8, 65_501)) }, 1, 'jpeg', opts(), deps))).toBe('too-complex@1');
  });

  it('puts transparent parts on white by default, or on the colour picked', async () => {
    const input = storedPng(photo(200, 100, true));
    const white = await decodeJpeg((await convertImage({ name: 'logo.png', bytes: input }, 0, 'jpeg', opts(), deps)).file.bytes);
    for (const v of rgbAt(white, 20, 50)) expect(v).toBeGreaterThan(249);
    const black = await decodeJpeg((await convertImage({ name: 'logo.png', bytes: input }, 0, 'jpeg', opts({ background: parseColour('#000000') }), deps)).file.bytes);
    for (const v of rgbAt(black, 20, 50)) expect(v).toBeLessThan(6);
  });

  it('half-transparent pixels are blended with the background, not cut off', async () => {
    const px = photo(64, 64);
    for (let i = 0; i < px.data.length; i += 4) {
      px.data[i] = 0;
      px.data[i + 1] = 0;
      px.data[i + 2] = 0;
      px.data[i + 3] = 128;
    }
    const out = await decodeJpeg((await convertImage({ name: 'shadow.png', bytes: storedPng(px) }, 0, 'jpeg', opts({ quality: 100 }), deps)).file.bytes);
    // Black at half strength on white is mid grey.
    for (const v of rgbAt(out, 32, 32)) expect(Math.abs(v - 127)).toBeLessThan(4);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'jpeg', opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
