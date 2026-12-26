// Small pixel helpers shared by the image tools, without the resizer or encoders, so a tool loads only what it uses.
import { ToolError } from '../../shell/errors.ts';
import type { Pixels } from './codecs.ts';
import type { ImageHeader } from '../../shell/image-header.ts';

export const LIMITS = {
  /** Largest image, in pixels. "50 megapixel" phones save up to 8192 x 6144, 50.3 million. Its pixels alone take 200 MB of memory. */
  maxPixels: 51_000_000,
  /** When shrinking to reach a size, never go below this many pixels on the shorter side. */
  minSide: 16,
};

/** Most result bytes one batch may hold, the same cap as Split PDF and PDF to JPG: 50 big PNGs could pass 3 GB. */
export const MAX_OUTPUT_BYTES = 600_000_000;

/** Counts the bytes a batch has made so far, and stops the batch with 'too-complex' once they pass the cap. */
export function outputBudget(max = MAX_OUTPUT_BYTES): (bytes: number, fileIndex: number) => void {
  let held = 0;
  return (bytes, fileIndex) => {
    held += bytes;
    if (held > max) throw new ToolError('too-complex', fileIndex);
  };
}

export interface Decoder {
  decode(bytes: ArrayBuffer, header: ImageHeader, fileIndex: number): Promise<Pixels>;
}

/** Red, green and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** JPG has no transparency: see-through pixels are put on a solid colour, white unless the user picks another. */
export function onColour(px: Pixels, [r, g, b]: Rgb): Pixels {
  const data = new Uint8ClampedArray(px.data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = (px.data[i + 3] ?? 255) / 255;
    data[i] = Math.round((px.data[i] ?? 0) * a + r * (1 - a));
    data[i + 1] = Math.round((px.data[i + 1] ?? 0) * a + g * (1 - a));
    data[i + 2] = Math.round((px.data[i + 2] ?? 0) * a + b * (1 - a));
    data[i + 3] = 255;
  }
  return { data, width: px.width, height: px.height };
}

/** As image viewers show transparency. */
export const onWhite = (px: Pixels): Pixels => onColour(px, [255, 255, 255]);

export function hasTransparency(px: Pixels): boolean {
  for (let i = 3; i < px.data.length; i += 4) if ((px.data[i] ?? 255) < 255) return true;
  return false;
}
