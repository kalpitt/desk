// JPG to PNG: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { convertImage, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeJpeg, decodePng, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts: ConvertOptions = { quality: 100, background: [255, 255, 255] };

describe('JPG to PNG', () => {
  it('is lossless: the PNG holds exactly the pixels decoded from the JPG', async () => {
    const input = buf(await codecs.encodeJpeg(photo(320, 240), 85));
    const r = await convertImage({ name: 'परिवार ₹.jpg', bytes: input }, 2, 'png', opts, deps);
    expect(r.file).toMatchObject({ ext: 'png', from: 2, type: 'image/png', before: input.byteLength });
    expect(r.firstFrameOnly).toBe(false);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('png');
    const out = await decodePng(r.file.bytes);
    const original = await decodeJpeg(input);
    expect([out.width, out.height]).toEqual([320, 240]);
    expect(Buffer.from(out.data.buffer).equals(Buffer.from(original.data.buffer))).toBe(true);
  });

  it('the PNG is fully opaque, like the JPG', async () => {
    const r = await convertImage({ name: 'a.jpg', bytes: buf(await codecs.encodeJpeg(photo(50, 50), 80)) }, 0, 'png', opts, deps);
    const out = await decodePng(r.file.bytes);
    for (let i = 3; i < out.data.length; i += 4) expect(out.data[i]).toBe(255);
  });

  it('a JPG cut off inside its header is reported as damaged, naming the file', async () => {
    const whole = await codecs.encodeJpeg(photo(300, 200), 80);
    for (const cut of [3, 20, 200]) {
      expect(await errorOf(convertImage({ name: 'cut.jpg', bytes: buf(whole.subarray(0, cut)) }, 0, 'png', opts, deps))).toBe('damaged@0');
    }
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'png', opts, deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
