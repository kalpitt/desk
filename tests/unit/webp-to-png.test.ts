// WebP to PNG: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { convertImage, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodePng, decodeWebp, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts: ConvertOptions = { quality: 100, background: [255, 255, 255] };

describe('WebP to PNG', () => {
  it('keeps every decoded pixel exactly, transparency included', async () => {
    const input = buf(await codecs.encodeWebp(photo(300, 200, true), 85));
    const r = await convertImage({ name: 'sticker ₹.webp', bytes: input }, 0, 'png', opts, deps);
    expect(r.file).toMatchObject({ ext: 'png', from: 0, type: 'image/png', before: input.byteLength });
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('png');
    const out = await decodePng(r.file.bytes);
    const original = await decodeWebp(input);
    expect([out.width, out.height]).toEqual([300, 200]);
    expect(Buffer.from(out.data.buffer).equals(Buffer.from(original.data.buffer))).toBe(true);
    expect(out.data[(100 * 300 + 10) * 4 + 3]).toBe(0);
    expect(out.data[(100 * 300 + 250) * 4 + 3]).toBe(255);
  });

  it('converts each file of a batch on its own, naming the right original', async () => {
    const a = buf(await codecs.encodeWebp(photo(64, 32), 80));
    const b = buf(await codecs.encodeWebp(photo(20, 40), 80));
    const ra = await convertImage({ name: 'a.webp', bytes: a }, 0, 'png', opts, deps);
    const rb = await convertImage({ name: 'b.webp', bytes: b }, 1, 'png', opts, deps);
    expect(ra.file.from).toBe(0);
    expect(rb.file.from).toBe(1);
    const out = await decodePng(rb.file.bytes);
    expect([out.width, out.height]).toEqual([20, 40]);
  });

  it('a cut-off WebP is reported as damaged, naming the file', async () => {
    const whole = await codecs.encodeWebp(photo(300, 200), 80);
    expect(await errorOf(convertImage({ name: 'cut.webp', bytes: buf(whole.subarray(0, 200)) }, 4, 'png', opts, deps))).toBe('damaged@4');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'png', opts, deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
