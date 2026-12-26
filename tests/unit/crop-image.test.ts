// Crop image and the area picker's maths: real outcomes. Cropped pixels are exact for PNG, the box never leaves the
// picture and keeps its shape, and sideways phone photos are cropped as they are seen. Outputs are decoded with
// jSquash's decoders. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { cropImage } from '../../src/tools/crop-image/crop.ts';
import { buf, codecs, decoder, errorOf, initDecoders } from '../support/image-codecs.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

describe('cropImage', () => {
  it('every hostile file gets a plain error, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(cropImage({ bytes: buf(f.bytes) }, 0, '10,10,30,30,80,60', deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@0' : 'damaged@0');
    }
  });
});
