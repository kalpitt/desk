// Rotate and flip image: real outcomes. Turned pixels are exact; JPG photos turned by their orientation number keep
// every other byte; outputs are decoded with jSquash's decoders, not the encoders that wrote them.
// Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { hostileFiles } from '../fixtures/hostile.ts';
import { rotateImage } from '../../src/tools/rotate-image/rotate.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

describe('refusing bad files', () => {
  it('every hostile file gets a plain error', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(rotateImage({ bytes: buf(f.bytes) }, 0, { turn: 'cw', keepQuality: true }, deps));
      expect(['damaged@0', 'too-complex@0'], f.name).toContain(code);
    }
  });
});
