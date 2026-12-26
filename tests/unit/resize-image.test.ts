// Resize image: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { resizeImage, type ResizeOptions } from '../../src/tools/resize-image/resize.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decodeJpeg, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (o: Partial<ResizeOptions> = {}): ResizeOptions => ({ size: { percent: 50 }, format: 'same', quality: 85, maxBytes: 0, ...o });
const jpg = async (w: number, h: number, q = 92) => buf(await codecs.encodeJpeg(photo(w, h), q));

describe('Resize image: files', () => {
  it('with a size limit, the file comes out under it', async () => {
    const r = await resizeImage({ name: 'form.jpg', bytes: await jpg(1600, 1200, 95) }, 0, opts({ size: { width: 800, height: 800, fit: 'contain' }, maxBytes: 40_000 }), deps);
    expect(r.file.bytes.byteLength).toBeLessThanOrEqual(40_000);
    expect(r.missedTarget).toBe(false);
    expect((await decodeJpeg(r.file.bytes)).width).toBe(800);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(resizeImage({ name: f.name, bytes: buf(f.bytes) }, 1, opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
