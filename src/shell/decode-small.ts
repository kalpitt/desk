// Decoding pictures that only need to be small (a signature photo, a watermark logo) at their small size, so a
// 50-megapixel photo never sits full size in memory. The size is checked from the header first, then the browser
// shrinks the picture while decoding it, turned upright by its orientation number.
import { ToolError } from './errors.ts';
import { readHeader, type ImageHeader } from './image-header.ts';
import { jpegOrientation } from './jpeg-orientation.ts';
import { sniff } from './sniff.ts';
import type { OptionImage } from './types.ts';

/** The picture's size as seen: a JPEG stored sideways (orientation 5 to 8) is shown with its sides swapped. */
export function seenSize(bytes: ArrayBuffer, header: ImageHeader): { width: number; height: number } {
  const turned = header.kind === 'jpeg' && jpegOrientation(bytes) >= 5;
  return turned ? { width: header.height, height: header.width } : { width: header.width, height: header.height };
}

/**
 * Decodes a picture already shrunk so its longest side is at most `maxSide`. `size` is the picture as seen. Browsers
 * size the turned picture (Chromium does); one that sized it before turning would give the wrong shape, and then the
 * picture is decoded full size instead.
 */
export async function decodeAtMost(file: Blob, size: { width: number; height: number }, maxSide: number): Promise<ImageBitmap> {
  const scale = Math.min(1, maxSide / Math.max(size.width, size.height));
  if (scale === 1) return createImageBitmap(file, { imageOrientation: 'from-image' });
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  const small = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  if (Math.abs(small.width / small.height - size.width / size.height) < 0.02) return small;
  small.close();
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

/**
 * A logo for a watermark, decoded upright with its longest side at most `maxSide`. Anything that is not a PNG, JPG
 * or WebP, or claims more than `maxPixels` (a small file can claim 50,000 x 50,000), is `bad-logo` before decoding.
 */
export async function decodeLogo(logo: OptionImage, maxSide: number, maxPixels: number): Promise<{ bitmap: ImageBitmap; kind: 'png' | 'jpeg' | 'webp' }> {
  if (!logo || logo.bytes.byteLength === 0) throw new ToolError('bad-logo');
  const kind = sniff(new Uint8Array(logo.bytes, 0, Math.min(1024, logo.bytes.byteLength)));
  if (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') throw new ToolError('bad-logo');
  let size: { width: number; height: number };
  try {
    const header = readHeader(logo.bytes, 0);
    if (header.width * header.height > maxPixels) throw new ToolError('bad-logo');
    size = seenSize(logo.bytes, header);
  } catch {
    throw new ToolError('bad-logo');
  }
  try {
    return { bitmap: await decodeAtMost(new Blob([logo.bytes]), size, maxSide), kind };
  } catch {
    throw new ToolError('bad-logo');
  }
}
