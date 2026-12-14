// Pictures of text for Annotate PDF, made in the worker with OffscreenCanvas: the browser shapes the text, so Hindi
// words join correctly, in the fonts this site ships (IBM Plex Sans, Noto Sans Devanagari).
import { ToolError } from '../../shell/errors.ts';
import { loadFonts } from '../watermark-image/render.ts';
import { LINE_HEIGHT, wrapText, type DrawText } from './annotate.ts';

const FAMILY = '"Desk Plex", "Desk Devanagari", sans-serif';
/** Largest side of a picture of text, in layout pixels (pxPerPt). Text past it is cut off. */
const MAX_SIDE = 8_000;
/**
 * Most pixels one picture of text may hold: 16 million, 64 MB while it is drawn. A long note in a wide box can ask for
 * more (8,000 x 8,000 is 256 MB); then it is drawn at a lower sharpness instead, at the same size on the page.
 */
export const MAX_PICTURE_PIXELS = 16_000_000;

/** How much to shrink a picture of `width` x `height` layout pixels so it holds at most `budget` pixels (1 = not at all). */
export function pictureShrink(width: number, height: number, budget = MAX_PICTURE_PIXELS): number {
  return Math.min(1, Math.sqrt(budget / Math.max(1, width * height)));
}

/** Lets the browser free a canvas's pixels now, not whenever the worker next collects garbage. */
function release(canvas: OffscreenCanvas): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Width and height in the result are layout pixels (pxPerPt pixels a point), which Annotate uses to size the picture
 * on the page; the PNG itself may hold fewer pixels when the picture was shrunk to fit MAX_PICTURE_PIXELS.
 */
export const drawTextPicture: DrawText = async (text, sizePt, widthPt, pxPerPt, hex) => {
  await loadFonts();
  const width = Math.max(1, Math.ceil(widthPt * pxPerPt));
  const fontPx = sizePt * pxPerPt;
  const probeCanvas = new OffscreenCanvas(1, 1);
  const probe = probeCanvas.getContext('2d');
  if (!probe) throw new ToolError('out-of-memory');
  probe.font = `${fontPx}px ${FAMILY}`;
  const lines = wrapText(text, width, (s) => probe.measureText(s).width);
  release(probeCanvas);
  const lineHeight = fontPx * LINE_HEIGHT;
  const layoutWidth = Math.min(MAX_SIDE, width);
  const layoutHeight = Math.min(MAX_SIDE, Math.max(1, Math.ceil(lines.length * lineHeight)));
  const shrink = pictureShrink(layoutWidth, layoutHeight);
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(layoutWidth * shrink)), Math.max(1, Math.round(layoutHeight * shrink)));
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ToolError('out-of-memory');
    ctx.scale(shrink, shrink);
    ctx.font = `${fontPx}px ${FAMILY}`;
    ctx.fillStyle = hex;
    ctx.textBaseline = 'middle';
    lines.forEach((line, n) => ctx.fillText(line, 0, (n + 0.5) * lineHeight));
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: layoutWidth, height: layoutHeight };
  } finally {
    release(canvas);
  }
};
