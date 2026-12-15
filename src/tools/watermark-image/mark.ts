// Add watermark to image, one file: check the header, decode, draw the mark, save again in the file's own format.
// Drawing is passed in (OffscreenCanvas in the worker), so unit tests can run the rest of the steps in Node.
import { ToolError } from '../../shell/errors.ts';
import { readHeader } from '../../shell/image-header.ts';
import type { Codecs, Pixels } from '../compress-image/codecs.ts';
import { LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { EXT, MIME, saveLike } from '../compress-image/save.ts';

export interface Marked {
  bytes: Uint8Array;
  ext: string;
  type: string;
  /** The original was animated; the new file has only its first frame. */
  animated: boolean;
}

export async function markImage(
  file: { bytes: ArrayBuffer },
  fileIndex: number,
  draw: (px: Pixels) => Pixels,
  deps: { codecs: Codecs; decoder: Decoder },
  onStep: (fraction: number) => void = () => {},
): Promise<Marked> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  const px = await deps.decoder.decode(file.bytes, header, fileIndex);
  onStep(0.4);
  const marked = draw(px);
  onStep(0.6);
  // Saved from the new pixels, so the photo's metadata (place, camera) is not carried over.
  const bytes = await saveLike(header.kind, new Uint8Array(file.bytes), marked, deps.codecs);
  return { bytes, ext: EXT[header.kind], type: MIME[header.kind], animated: header.animated };
}
