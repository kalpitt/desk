// Draws a text or logo watermark on a picture, in the worker, with OffscreenCanvas. The browser shapes the text,
// so Hindi and other scripts join correctly; fonts come from this site (IBM Plex Sans, Noto Sans Devanagari).
import { ToolError } from '../../shell/errors.ts';
import type { Pixels } from '../compress-image/codecs.ts';
import { FONT_URLS } from '../add-page-numbers/font-urls.ts';
import { layout, markWidth, type Place } from './layout.ts';

export interface WatermarkOptions {
  text: string;
  /** A decoded logo, or null for a text watermark. */
  logo: ImageBitmap | null;
  place: Place;
  /** 0 to 1 of the picture's width. */
  size: number;
  /** 0 to 1. */
  opacity: number;
  /** "#rrggbb", for text. */
  colour: string;
}

const FAMILY = '"Desk Plex", "Desk Devanagari", sans-serif';

let fontsReady: Promise<void> | undefined;
/** Loads the two fonts into this worker once. Browsers without worker fonts fall back to their own sans-serif. */
export function loadFonts(): Promise<void> {
  const scope = globalThis as unknown as { fonts?: FontFaceSet };
  if (!scope.fonts || typeof FontFace === 'undefined') return Promise.resolve();
  return (fontsReady ??= Promise.all([
    new FontFace('Desk Plex', `url(${FONT_URLS.latin})`).load(),
    new FontFace('Desk Devanagari', `url(${FONT_URLS.devanagari})`, { unicodeRange: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20B9, U+25CC, U+A8E0-A8FF' }).load(),
  ]).then(
    (faces) => {
      for (const f of faces) scope.fonts!.add(f);
    },
    () => undefined, // a font that fails to load leaves the system font in place
  ));
}

/** Black or white, whichever stands out more against `hex`, for the thin outline that keeps text readable. */
export function outlineFor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum > 140 ? '#000000' : '#ffffff';
}

export function drawWatermark(px: Pixels, opts: WatermarkOptions): Pixels {
  const canvas = new OffscreenCanvas(px.width, px.height);
  try {
    return drawOn(canvas, px, opts);
  } finally {
    // Free the canvas's own copy of the pixels, also when drawing fails.
    canvas.width = canvas.height = 0;
  }
}

function drawOn(canvas: OffscreenCanvas, px: Pixels, opts: WatermarkOptions): Pixels {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ToolError('out-of-memory');
  ctx.putImageData(new ImageData(px.data, px.width, px.height), 0, 0); // putImageData copies; no extra copy here
  const w = markWidth(px.width, opts.size);
  let h: number;
  let draw: () => void;
  if (opts.logo) {
    const logo = opts.logo;
    h = Math.max(1, Math.round((w * logo.height) / logo.width));
    draw = () => ctx.drawImage(logo, -w / 2, -h / 2, w, h);
  } else {
    ctx.font = `100px ${FAMILY}`;
    const measured = Math.max(1, ctx.measureText(opts.text).width);
    const fontSize = Math.max(4, (100 * w) / measured);
    ctx.font = `${fontSize}px ${FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, fontSize / 18);
    h = fontSize * 1.2;
    draw = () => {
      ctx.strokeStyle = outlineFor(opts.colour);
      ctx.globalAlpha = opts.opacity * 0.5;
      ctx.strokeText(opts.text, 0, 0);
      ctx.fillStyle = opts.colour;
      ctx.globalAlpha = opts.opacity;
      ctx.fillText(opts.text, 0, 0);
    };
  }
  ctx.globalAlpha = opts.opacity;
  for (const m of layout(px.width, px.height, w, h, opts.place)) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    draw();
    ctx.restore();
  }
  const img = ctx.getImageData(0, 0, px.width, px.height);
  return { data: img.data, width: img.width, height: img.height };
}
