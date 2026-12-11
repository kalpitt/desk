// Pictures of text for Annotate PDF, made in the worker with OffscreenCanvas: the browser shapes the text, so Hindi
// words join correctly, in the fonts this site ships (IBM Plex Sans, Noto Sans Devanagari).
import { ToolError } from '../../shell/errors.ts';
import { loadFonts } from '../watermark-image/render.ts';
import { LINE_HEIGHT, wrapText, type DrawText } from './annotate.ts';

const FAMILY = '"Desk Plex", "Desk Devanagari", sans-serif';
/** Largest side of a picture of text, in pixels. */
const MAX_SIDE = 8_000;

export const drawTextPicture: DrawText = async (text, sizePt, widthPt, pxPerPt, hex) => {
  await loadFonts();
  const width = Math.max(1, Math.ceil(widthPt * pxPerPt));
  const fontPx = sizePt * pxPerPt;
  const probe = new OffscreenCanvas(1, 1).getContext('2d');
  if (!probe) throw new ToolError('out-of-memory');
  probe.font = `${fontPx}px ${FAMILY}`;
  const lines = wrapText(text, width, (s) => probe.measureText(s).width);
  const lineHeight = fontPx * LINE_HEIGHT;
  const height = Math.min(MAX_SIDE, Math.max(1, Math.ceil(lines.length * lineHeight)));
  const ctx = new OffscreenCanvas(Math.min(MAX_SIDE, width), height).getContext('2d');
  if (!ctx) throw new ToolError('out-of-memory');
  ctx.font = `${fontPx}px ${FAMILY}`;
  ctx.fillStyle = hex;
  ctx.textBaseline = 'middle';
  lines.forEach((line, n) => ctx.fillText(line, 0, (n + 0.5) * lineHeight));
  const blob = await (ctx.canvas as OffscreenCanvas).convertToBlob({ type: 'image/png' });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: ctx.canvas.width, height: ctx.canvas.height };
};
