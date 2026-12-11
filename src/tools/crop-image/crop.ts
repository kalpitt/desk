// Crop image: keep one area of a picture. The picture is decoded upright (its orientation tag applied, as the area
// was picked on the upright picture), the area's pixels are copied exactly, and the result is saved in the same
// format: PNG and lossless WebP without any loss, JPG and lossy WebP at high quality.
import { ToolError } from '../../shell/errors.ts';
import { parseRegion } from '../../shell/region.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs, Pixels } from '../compress-image/codecs.ts';
import { readHeader } from '../../shell/image-header.ts';
import { LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { EXT, MIME, saveLike } from '../compress-image/save.ts';

/** Copy one rectangle of pixels. */
export function cropPixels(px: Pixels, x: number, y: number, w: number, h: number): Pixels {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const from = ((y + row) * px.width + x) * 4;
    out.set(px.data.subarray(from, from + w * 4), row * w * 4);
  }
  return { data: out, width: w, height: h };
}

export interface Cropped {
  file: OutputFile;
  width: number;
  height: number;
  /** The area was the whole picture, so the original comes back unchanged. */
  unchanged: boolean;
  /** The picture was animated and the new file keeps only its first frame. */
  firstFrameOnly: boolean;
}

export async function cropImage(
  file: { bytes: ArrayBuffer },
  fileIndex: number,
  region: string,
  deps: { codecs: Codecs; decoder: Decoder },
  onStep: (fraction: number) => void = () => {},
): Promise<Cropped> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  const original = new Uint8Array(file.bytes);
  const out = (bytes: Uint8Array): OutputFile => ({
    ext: EXT[header.kind],
    from: fileIndex,
    type: MIME[header.kind],
    bytes: bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer,
  });
  const px = await deps.decoder.decode(file.bytes, header, fileIndex);
  onStep(0.4);
  const area = parseRegion(region, px.width, px.height);
  if (!area || (area.w === px.width && area.h === px.height)) {
    return { file: out(original), width: px.width, height: px.height, unchanged: true, firstFrameOnly: false };
  }
  const cut = cropPixels(px, area.x, area.y, area.w, area.h);
  onStep(0.6);
  const bytes = await saveLike(header.kind, original, cut, deps.codecs);
  return { file: out(bytes), width: area.w, height: area.h, unchanged: false, firstFrameOnly: header.animated };
}
