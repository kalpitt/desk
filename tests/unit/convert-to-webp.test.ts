// Convert to WebP: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { convertImage, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeWebp, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo, storedPng } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (quality = 80): ConvertOptions => ({ quality, background: [255, 255, 255] });

describe('Convert to WebP', () => {
  it('a high-quality JPG becomes a much smaller WebP that looks the same', async () => {
    const px = photo(640, 480);
    const input = buf(await codecs.encodeJpeg(px, 97));
    const r = await convertImage({ name: 'hero ₹.jpg', bytes: input }, 0, 'webp', opts(), deps);
    expect(r.file).toMatchObject({ ext: 'webp', from: 0, type: 'image/webp', before: input.byteLength });
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength * 0.6);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('webp');
    const out = await decodeWebp(r.file.bytes);
    expect([out.width, out.height]).toEqual([640, 480]);
    expect(difference(px, out)).toBeLessThan(8);
  });

  it('keeps a PNG transparent', async () => {
    const r = await convertImage({ name: 'logo.png', bytes: storedPng(photo(200, 100, true)) }, 1, 'webp', opts(), deps);
    const out = await decodeWebp(r.file.bytes);
    expect(out.data[(50 * 200 + 10) * 4 + 3]).toBe(0);
    expect(out.data[(50 * 200 + 150) * 4 + 3]).toBe(255);
  });

  it('a picture longer than WebP can store is refused by name; one that just fits is converted', async () => {
    const fits = await convertImage({ name: 'long.png', bytes: storedPng(photo(8, 16_383)) }, 0, 'webp', opts(), deps);
    const out = await decodeWebp(fits.file.bytes);
    expect([out.width, out.height]).toEqual([8, 16_383]);
    const tooLong = storedPng(photo(8, 16_384));
    expect(await errorOf(convertImage({ name: 'longer.png', bytes: tooLong }, 1, 'webp', opts(), deps))).toBe('too-complex@1');
    // JPG has room for it.
    expect(await errorOf(convertImage({ name: 'longer.png', bytes: tooLong }, 1, 'jpeg', opts(), deps))).toBe('ok');
  });

  it('the quality slider changes the size', async () => {
    const input = storedPng(photo(400, 300));
    const high = await convertImage({ name: 'a.png', bytes: input }, 0, 'webp', opts(95), deps);
    const low = await convertImage({ name: 'a.png', bytes: input }, 0, 'webp', opts(30), deps);
    expect(low.file.bytes.byteLength).toBeLessThan(high.file.bytes.byteLength * 0.6);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'webp', opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
