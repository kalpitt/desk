// Convert to WebP: real outcomes, decoded again with separate decoders. Every image is made up (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { convertImage, type ConvertOptions } from '../../src/tools/compress-image/convert.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';

beforeAll(initDecoders);

const deps = { codecs, decoder };
const opts = (quality = 80): ConvertOptions => ({ quality, background: [255, 255, 255] });

describe('Convert to WebP', () => {
  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(convertImage({ name: f.name, bytes: buf(f.bytes) }, 1, 'webp', opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
