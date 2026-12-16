// The watermark as one picture, made in the worker with OffscreenCanvas: typed text drawn by the browser (so Hindi
// joins correctly, in fonts from this site), or the chosen logo turned upright. PDF readers then only show a picture.
import { ToolError } from '../../shell/errors.ts';
import { decodeLogo } from '../../shell/decode-small.ts';
import type { OptionImage } from '../../shell/types.ts';
import { LIMITS } from '../compress-image/pixels.ts';
import { loadFonts, outlineFor } from '../watermark-image/render.ts';
import type { MarkImage } from './stamp.ts';

const FAMILY = '"Desk Plex", "Desk Devanagari", sans-serif';
/** Widest picture made for the mark: sharp on an A3 page printed at 300 dpi, still small in the file. */
const MAX_WIDTH = 4_000;

function canvas2d(width: number, height: number): OffscreenCanvasRenderingContext2D {
  const ctx = new OffscreenCanvas(width, height).getContext('2d');
  if (!ctx) throw new ToolError('out-of-memory');
  return ctx;
}

/** Saves the canvas, then frees its pixels, also when saving fails. */
async function toBytes(ctx: OffscreenCanvasRenderingContext2D, type: 'image/png' | 'image/jpeg'): Promise<Uint8Array> {
  const canvas = ctx.canvas as OffscreenCanvas;
  try {
    const blob = await canvas.convertToBlob(type === 'image/jpeg' ? { type, quality: 0.92 } : { type });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function textMark(text: string, colour: string): Promise<MarkImage> {
  await loadFonts();
  const probe = canvas2d(1, 1);
  probe.font = `200px ${FAMILY}`;
  const measured = Math.max(1, probe.measureText(text).width);
  const size = Math.min(200, (200 * (MAX_WIDTH - 40)) / measured);
  probe.font = `${size}px ${FAMILY}`;
  const width = Math.ceil(probe.measureText(text).width + size * 0.3);
  const height = Math.ceil(size * 1.4);
  const ctx = canvas2d(width, height);
  ctx.font = `${size}px ${FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, size / 18);
  ctx.strokeStyle = outlineFor(colour);
  ctx.globalAlpha = 0.5;
  ctx.strokeText(text, width / 2, height / 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colour;
  ctx.fillText(text, width / 2, height / 2);
  return { bytes: await toBytes(ctx, 'image/png'), kind: 'png', aspect: height / width };
}

export async function logoMark(logo: OptionImage): Promise<MarkImage> {
  const { bitmap, kind } = await decodeLogo(logo, MAX_WIDTH, LIMITS.maxPixels);
  try {
    const ctx = canvas2d(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    // A JPG logo has no transparency: keep it a JPG, which stays far smaller than a PNG of a photo.
    const jpeg = kind === 'jpeg';
    return { bytes: await toBytes(ctx, jpeg ? 'image/jpeg' : 'image/png'), kind: jpeg ? 'jpeg' : 'png', aspect: bitmap.height / bitmap.width };
  } finally {
    bitmap.close();
  }
}
