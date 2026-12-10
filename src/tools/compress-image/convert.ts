// The image converters (WebP to JPG, PNG to JPG, JPG to PNG, WebP to PNG, Convert to WebP): decode one picture,
// then save it in the new format. Kept apart from the browser so unit tests can run it in Node.
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs } from './codecs.ts';
import { readHeader } from '../../shell/image-header.ts';
import { hasTransparency, LIMITS, onColour, type Decoder, type Rgb } from './pixels.ts';

export type Target = 'jpeg' | 'png' | 'webp';

export interface ConvertOptions {
  /** 1 to 100. Used for JPG and WebP; PNG is lossless. */
  quality: number;
  /** For JPG, which has no transparency: the colour put behind see-through areas. */
  background: Rgb;
}

export interface Converted {
  file: OutputFile;
  /** The original was animated; the new file has only its first frame. */
  firstFrameOnly: boolean;
}

const MIME: Record<Target, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT: Record<Target, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

/** "#rrggbb" to red, green and blue. Anything else is white. */
export function parseColour(hex: unknown): Rgb {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return [255, 255, 255];
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export async function convertImage(
  file: { name: string; bytes: ArrayBuffer },
  fileIndex: number,
  target: Target,
  opts: ConvertOptions,
  deps: { codecs: Codecs; decoder: Decoder },
  /** How far through this one file the work is, from 0 to below 1. */
  onStep: (fraction: number) => void = () => {},
): Promise<Converted> {
  const header = readHeader(file.bytes, fileIndex);
  // Checked before decoding, so a hostile header cannot make the browser allocate gigabytes.
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  let px = await deps.decoder.decode(file.bytes, header, fileIndex);
  if (px.width * px.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  onStep(0.3);
  let bytes: Uint8Array;
  if (target === 'jpeg') {
    if (hasTransparency(px)) px = onColour(px, opts.background);
    bytes = await deps.codecs.encodeJpeg(px, opts.quality);
  } else if (target === 'webp') {
    bytes = await deps.codecs.encodeWebp(px, opts.quality);
  } else {
    // Lossless: every pixel, and its transparency, stays exactly as decoded.
    bytes = await deps.codecs.optimisePng(px);
  }
  const out = bytes.buffer.byteLength === bytes.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer;
  return {
    file: { ext: EXT[target], from: fileIndex, type: MIME[target], bytes: out, before: file.bytes.byteLength },
    firstFrameOnly: header.animated,
  };
}
