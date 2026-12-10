// Rotate and flip image. JPG photos are turned by their EXIF orientation number when the user keeps full quality,
// so nothing is saved again. Otherwise the picture is decoded upright, its pixels are moved exactly, and it is saved
// again in its own format: PNG and lossless WebP without any loss, JPG and lossy WebP at high quality.
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs } from '../compress-image/codecs.ts';
import { readHeader } from '../compress-image/header.ts';
import { LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { jpegOrientation } from '../jpg-to-pdf/orientation.ts';
import { setJpegOrientation } from './jpeg-tag.ts';
import { combine, turnPixels, type Turn } from './orient.ts';

/** Quality for pictures that must be saved again in a lossy format. */
export const QUALITY = 92;

export interface RotateOptions {
  /** A turn, or 'upright': only apply the photo's own orientation to its pixels. */
  turn: Turn | 'upright';
  /** JPG only: change the orientation number instead of saving the pixels again. */
  keepQuality: boolean;
}

export interface Rotated {
  file: OutputFile;
  /** Turned by its orientation number (no pixel saved again). */
  bySetting: boolean;
  /** The original was animated; the new file has only its first frame. */
  firstFrameOnly: boolean;
}

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;

/** A WebP saved without loss has a VP8L chunk. */
export function isLosslessWebp(b: Uint8Array): boolean {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 12; at + 8 <= b.length; ) {
    const id = String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
    if (id === 'VP8L') return true;
    if (id === 'VP8 ') return false;
    at += 8 + dv.getUint32(at + 4, true) + (dv.getUint32(at + 4, true) & 1);
  }
  return false;
}

export async function rotateImage(
  file: { bytes: ArrayBuffer },
  fileIndex: number,
  opts: RotateOptions,
  deps: { codecs: Codecs; decoder: Decoder },
  onStep: (fraction: number) => void = () => {},
): Promise<Rotated> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  const original = new Uint8Array(file.bytes);
  const out = (bytes: Uint8Array): OutputFile => ({
    ext: EXT[header.kind],
    from: fileIndex,
    type: MIME[header.kind],
    bytes: bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer,
    before: file.bytes.byteLength,
  });

  if (header.kind === 'jpeg' && opts.keepQuality && opts.turn !== 'upright') {
    const orientation = combine(jpegOrientation(file.bytes), opts.turn);
    return { file: out(setJpegOrientation(original, orientation, fileIndex)), bySetting: true, firstFrameOnly: false };
  }

  // The browser's decoder already applies the photo's own orientation, so these pixels are upright.
  let px = await deps.decoder.decode(file.bytes, header, fileIndex);
  if (px.width * px.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  onStep(0.3);
  if (opts.turn !== 'upright') px = turnPixels(px, opts.turn);
  onStep(0.5);
  const bytes =
    header.kind === 'jpeg'
      ? await deps.codecs.encodeJpeg(px, QUALITY)
      : header.kind === 'webp'
        ? await deps.codecs.encodeWebp(px, QUALITY, isLosslessWebp(original))
        : await deps.codecs.optimisePng(px);
  return { file: out(bytes), bySetting: false, firstFrameOnly: header.animated };
}
