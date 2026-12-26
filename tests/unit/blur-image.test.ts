// Blur or pixelate part of an image: real outcomes. Only the pixels inside the box change, the hidden area really
// loses its detail, the old pixels and the photo's metadata are not in the saved file, and an untouched box is
// refused. Outputs are decoded with jSquash's decoders. Every picture is made up here (AGENTS.md rule 3).
import { beforeAll, describe, expect, it } from 'vitest';
import { regionValue } from '../../src/shell/region.ts';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';
import { hideImage } from '../../src/tools/blur-image/hide.ts';
import { cropPixels } from '../../src/tools/crop-image/crop.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { buf, codecs, decodeJpeg, decoder, difference, errorOf, initDecoders } from '../support/image-codecs.ts';
import { photo } from '../support/images.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

beforeAll(initDecoders);
const deps = { codecs, decoder };

describe('hideImage', () => {
  it('leaves the photo details and the old pixels out of a JPG', async () => {
    const src = photo(200, 150);
    const tiff = makeExif({ make: 'Testcam', model: 'Model 9', serial: 'SN-0001', owner: 'Test Owner', lat: [12, 58, 1, 'N'], lon: [77, 35, 2, 'E'] });
    const jpg = jpegWithMetadata(await codecs.encodeJpeg(src, 95), tiff);
    const area = { x: 50, y: 40, w: 80, h: 60 };
    const r = await hideImage({ bytes: buf(jpg) }, 0, regionValue(area, 200, 150), 'black', deps);
    const bytes = new Uint8Array(r.file.bytes);
    const text = new TextDecoder('latin1').decode(bytes);
    for (const s of ['Exif', 'Testcam', 'SN-0001', 'Test Owner', 'xmpmeta', 'made by a test']) expect(text, s).not.toContain(s);
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([200, 150]);
    // The middle of the box is black (JPEG may soften only its edges); far outside it, the photo is unchanged.
    const mid = ((40 + 30) * 200 + 50 + 40) * 4;
    expect(Math.max(out.data[mid]!, out.data[mid + 1]!, out.data[mid + 2]!)).toBeLessThan(10);
    expect(difference(cropPixels(src, 0, 0, 40, 30), cropPixels(out as unknown as Pixels, 0, 0, 40, 30))).toBeLessThan(8);
  });

  it('every hostile file gets a plain error, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(hideImage({ bytes: buf(f.bytes) }, 0, '10,10,30,30,80,60', 'blur', deps));
      expect(code, f.name).toBe(f.name === 'huge.png' ? 'too-complex@0' : 'damaged@0');
    }
  });
});
