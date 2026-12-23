// Blur or pixelate part of an image: the pixels inside one box are replaced, in the saved picture itself. There is no
// layer to peel off and no copy of the old pixels: the picture is decoded upright, changed, and encoded again from
// the changed pixels, so the photo's metadata (including the small preview photo some cameras store) is left behind too.
import { ToolError } from '../../shell/errors.ts';
import { parseRegion, type Rect } from '../../shell/region.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs, Pixels } from '../compress-image/codecs.ts';
import { readHeader } from '../../shell/image-header.ts';
import { LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { EXT, MIME, saveLike } from '../compress-image/save.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

export type HideStyle = 'pixelate' | 'blur' | 'black';
/**
 * Size of one pixelation block, in pixels: about five blocks across the box's short side, and never under 8 pixels,
 * so a face or a short line of text is left as a few flat squares.
 */
export function blockSize(r: Rect): number {
  return Math.max(8, Math.ceil(Math.min(r.w, r.h) / 5));
}

/** Radius of the blur, in pixels, on the same scale: a fifth of the box's short side, never under 6 pixels. */
export function blurRadius(r: Rect): number {
  return Math.max(6, Math.ceil(Math.min(r.w, r.h) / 5));
}

/**
 * Every block inside the box takes the average colour of its pixels. Blocks start at the box's top-left corner.
 * See-through pixels count by how solid they are, so the colour stored under them never shows up in the result.
 */
export function pixelate(px: Pixels, r: Rect, block: number): void {
  const { data, width } = px;
  for (let by = r.y; by < r.y + r.h; by += block) {
    const bh = Math.min(block, r.y + r.h - by);
    for (let bx = r.x; bx < r.x + r.w; bx += block) {
      const bw = Math.min(block, r.x + r.w - bx);
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let y = by; y < by + bh; y++) {
        for (let x = bx, i = (y * width + bx) * 4; x < bx + bw; x++, i += 4) {
          const a = data[i + 3]!;
          sr += data[i]! * a;
          sg += data[i + 1]! * a;
          sb += data[i + 2]! * a;
          sa += a;
        }
      }
      const solid = sa || 1;
      const c = [Math.round(sr / solid), Math.round(sg / solid), Math.round(sb / solid), Math.round(sa / (bw * bh))] as const;
      for (let y = by; y < by + bh; y++) {
        for (let x = bx, i = (y * width + bx) * 4; x < bx + bw; x++, i += 4) {
          data[i] = c[0];
          data[i + 1] = c[1];
          data[i + 2] = c[2];
          data[i + 3] = c[3];
        }
      }
    }
  }
}

/**
 * One pass of a box blur along a row or column of the box, reading only pixels inside the box (edges repeated).
 * Colours are weighted by how solid each pixel is, as in pixelate.
 */
function blurLine(data: Uint8ClampedArray, start: number, step: number, n: number, radius: number, tmp: Float64Array): void {
  for (let k = 0; k < n; k++) {
    const i = start + k * step;
    const a = data[i + 3]!;
    for (let c = 0; c < 3; c++) tmp[k * 4 + c] = data[i + c]! * a;
    tmp[k * 4 + 3] = a;
  }
  const at = (k: number, c: number) => tmp[Math.min(n - 1, Math.max(0, k)) * 4 + c]!;
  const size = radius * 2 + 1;
  const sum = [0, 0, 0, 0] as [number, number, number, number];
  for (let k = -radius; k <= radius; k++) for (let c = 0; c < 4; c++) sum[c]! += at(k, c);
  for (let k = 0; k < n; k++) {
    const i = start + k * step;
    const solid = sum[3] || 1;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(sum[c]! / solid);
    data[i + 3] = Math.round(sum[3] / size);
    for (let c = 0; c < 4; c++) sum[c]! += at(k + radius + 1, c) - at(k - radius, c);
  }
}

/** Three box blurs across and down, close to a Gaussian blur. Pixels outside the box neither change nor count. */
export function blur(px: Pixels, r: Rect, radius: number): void {
  const { data, width } = px;
  const tmp = new Float64Array(Math.max(r.w, r.h) * 4);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = r.y; y < r.y + r.h; y++) blurLine(data, (y * width + r.x) * 4, 4, r.w, radius, tmp);
    for (let x = r.x; x < r.x + r.w; x++) blurLine(data, (r.y * width + x) * 4, width * 4, r.h, radius, tmp);
  }
}

/** A solid black box, fully opaque. */
export function blackOut(px: Pixels, r: Rect): void {
  const { data, width } = px;
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x, i = (y * width + r.x) * 4; x < r.x + r.w; x++, i += 4) {
      data[i] = data[i + 1] = data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
}

export function hideArea(px: Pixels, r: Rect, style: HideStyle): void {
  if (style === 'black') blackOut(px, r);
  else if (style === 'blur') blur(px, r, blurRadius(r));
  else pixelate(px, r, blockSize(r));
}

export interface Hidden {
  file: OutputFile;
  area: Rect;
  /** The picture was animated and the new file keeps only its first frame. */
  firstFrameOnly: boolean;
}

export async function hideImage(
  file: { bytes: ArrayBuffer },
  fileIndex: number,
  region: string,
  style: HideStyle,
  deps: { codecs: Codecs; decoder: Decoder },
  onStep: (fraction: number) => void = () => {},
): Promise<Hidden> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  const px = await deps.decoder.decode(file.bytes, header, fileIndex);
  onStep(0.4);
  // An untouched box covers the whole picture. Hiding everything is almost never meant, so ask for a box instead.
  const area = parseRegion(region, px.width, px.height);
  if (!area || (area.w === px.width && area.h === px.height)) throw new ToolError('no-area');
  hideArea(px, area, style);
  onStep(0.6);
  const bytes = await saveLike(header.kind, new Uint8Array(file.bytes), px, deps.codecs);
  return {
    file: { ext: EXT[header.kind], from: fileIndex, type: MIME[header.kind], bytes: ownBuffer(bytes) },
    area,
    firstFrameOnly: header.animated,
  };
}
