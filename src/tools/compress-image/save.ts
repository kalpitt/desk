// Saving a picture again in the format it came in, after a tool changed its pixels (Rotate image, Watermark image):
// PNG without loss, WebP without loss when the original was lossless, JPG and lossy WebP at high quality.
import type { Codecs, Pixels } from './codecs.ts';
import type { ImageKind } from '../../shell/image-header.ts';

/** Quality for pictures that must be saved again in a lossy format. */
export const SAVE_QUALITY = 92;

export const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
export const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;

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

export function saveLike(kind: ImageKind, original: Uint8Array, px: Pixels, codecs: Codecs): Promise<Uint8Array> {
  if (kind === 'jpeg') return codecs.encodeJpeg(px, SAVE_QUALITY);
  if (kind === 'webp') return codecs.encodeWebp(px, SAVE_QUALITY, isLosslessWebp(original));
  return codecs.optimisePng(px);
}
