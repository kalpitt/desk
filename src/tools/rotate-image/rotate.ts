// Rotate and flip image. JPG photos are turned by their EXIF orientation number when the user keeps full quality,
// so nothing is saved again. Otherwise the picture is decoded upright, its pixels are moved exactly, and it is saved
// again in its own format: PNG and lossless WebP without any loss, JPG and lossy WebP at high quality.
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs } from '../compress-image/codecs.ts';
import { readHeader } from '../../shell/image-header.ts';
import { LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { EXT, MIME, saveLike } from '../compress-image/save.ts';
import { jpegOrientation } from '../../shell/jpeg-orientation.ts';
import { setJpegOrientation } from './jpeg-tag.ts';
import { combine, turnPixels, type Turn } from './orient.ts';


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
  // No `before`: rotating is not about size, and a turn by orientation number keeps the size, which ToolShell
  // would show as "unchanged, it could not be made smaller". The file shows its own size only.
  const out = (bytes: Uint8Array): OutputFile => ({
    ext: EXT[header.kind],
    from: fileIndex,
    type: MIME[header.kind],
    bytes: bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer,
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
  const bytes = await saveLike(header.kind, original, px, deps.codecs);
  return { file: out(bytes), bySetting: false, firstFrameOnly: header.animated };
}
