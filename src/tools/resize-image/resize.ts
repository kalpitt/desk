// Resize image: work out the new size, resize with Lanczos (pica), then save, optionally under a size in KB.
// Kept apart from the browser's decoder so unit tests can run it in Node.
import { ToolError } from '../../shell/errors.ts';
import type { OptionValues, OutputFile } from '../../shell/types.ts';
import type { Codecs, Pixels } from '../compress-image/codecs.ts';
import { fitByQuality, resizePixels } from '../compress-image/compress.ts';
import { readHeader, type ImageKind } from '../../shell/image-header.ts';
import { hasTransparency, LIMITS, onWhite, type Decoder } from '../compress-image/pixels.ts';

export type Fit = 'contain' | 'cover' | 'stretch';

export interface Box {
  width: number;
  height: number;
}

export interface ResizeOptions {
  /** Either a percentage of the original, or a box in pixels with a way to fit the picture into it. */
  size: { percent: number } | (Box & { fit: Fit });
  format: 'same' | ImageKind;
  /** JPG and WebP quality, 1 to 100, when there is no size limit. */
  quality: number;
  /** Largest file in bytes, or 0 for no limit. */
  maxBytes: number;
}

export interface Resized {
  file: OutputFile;
  firstFrameOnly: boolean;
  missedTarget: boolean;
}

/** Ready-made sizes. Photo sizes are at 300 dots per inch, the usual print resolution. */
export const PRESETS: Record<string, Box & { fit: Fit }> = {
  'photo-35x45': { width: 413, height: 531, fit: 'cover' },
  'photo-2x2': { width: 600, height: 600, fit: 'cover' },
  square: { width: 1080, height: 1080, fit: 'cover' },
  hd: { width: 1280, height: 720, fit: 'contain' },
  'full-hd': { width: 1920, height: 1080, fit: 'contain' },
};

const MIME: Record<ImageKind, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT: Record<ImageKind, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

/** Where to cut from the original, and the size to resize that part to. */
export interface Plan {
  crop: { x: number; y: number; width: number; height: number };
  width: number;
  height: number;
}

export function plan(src: Box, size: ResizeOptions['size']): Plan {
  const whole = { x: 0, y: 0, width: src.width, height: src.height };
  const side = (n: number) => Math.max(1, Math.round(n));
  if ('percent' in size) {
    return { crop: whole, width: side((src.width * size.percent) / 100), height: side((src.height * size.percent) / 100) };
  }
  const W = side(size.width);
  const H = side(size.height);
  if (size.fit === 'stretch') return { crop: whole, width: W, height: H };
  if (size.fit === 'contain') {
    const s = Math.min(W / src.width, H / src.height);
    return { crop: whole, width: Math.min(W, side(src.width * s)), height: Math.min(H, side(src.height * s)) };
  }
  // Cover: fill the whole box and trim the edges that stick out, keeping the middle.
  const s = Math.max(W / src.width, H / src.height);
  const cw = Math.min(src.width, side(W / s));
  const ch = Math.min(src.height, side(H / s));
  return { crop: { x: Math.floor((src.width - cw) / 2), y: Math.floor((src.height - ch) / 2), width: cw, height: ch }, width: W, height: H };
}

function cropPixels(px: Pixels, c: Plan['crop']): Pixels {
  if (c.x === 0 && c.y === 0 && c.width === px.width && c.height === px.height) return px;
  const data = new Uint8ClampedArray(c.width * c.height * 4);
  for (let row = 0; row < c.height; row++) {
    const from = ((c.y + row) * px.width + c.x) * 4;
    data.set(px.data.subarray(from, from + c.width * 4), row * c.width * 4);
  }
  return { data, width: c.width, height: c.height };
}

export async function resizeImage(
  file: { name: string; bytes: ArrayBuffer },
  fileIndex: number,
  opts: ResizeOptions,
  deps: { codecs: Codecs; decoder: Decoder },
  onStep: (fraction: number) => void = () => {},
): Promise<Resized> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  let px = await deps.decoder.decode(file.bytes, header, fileIndex);
  if (px.width * px.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  onStep(0.2);
  // Planned from the decoded picture, which the browser has already turned upright.
  const p = plan(px, opts.size);
  if (p.width * p.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  px = cropPixels(px, p.crop);
  if (px.width !== p.width || px.height !== p.height) px = await resizePixels(px, p.width, p.height);
  onStep(0.5);

  const kind: ImageKind = opts.format === 'same' ? header.kind : opts.format;
  if (kind === 'jpeg' && hasTransparency(px)) px = onWhite(px);
  let bytes: Uint8Array;
  let missedTarget = false;
  if (kind === 'png') {
    bytes = await deps.codecs.optimisePng(px);
    missedTarget = opts.maxBytes > 0 && bytes.byteLength > opts.maxBytes;
  } else {
    const encode = (q: number) => (kind === 'jpeg' ? deps.codecs.encodeJpeg(px, q) : deps.codecs.encodeWebp(px, q));
    if (opts.maxBytes > 0) {
      const r = await fitByQuality(encode, opts.maxBytes, (n) => onStep(0.5 + 0.45 * Math.min(1, n / 7)));
      bytes = r.bytes;
      missedTarget = !r.fits;
    } else bytes = await encode(opts.quality);
  }
  const out = bytes.buffer.byteLength === bytes.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer;
  return {
    file: { ext: EXT[kind], from: fileIndex, type: MIME[kind], bytes: out, before: file.bytes.byteLength },
    firstFrameOnly: header.animated,
    missedTarget,
  };
}

/** The page's option values, checked and clamped. */
const num = (v: unknown, fallback: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback;
};

export function readOptions(o: OptionValues): ResizeOptions {
  const fit: Fit = o.fit === 'cover' || o.fit === 'stretch' ? o.fit : 'contain';
  const size: ResizeOptions['size'] =
    o.by === 'percent'
      ? { percent: num(o.percent, 50, 1, 400) }
      : o.by === 'preset'
        ? (PRESETS[String(o.preset)] ?? PRESETS['photo-35x45']!)
        : { width: num(o.width, 1200, 1, 20_000), height: num(o.height, 1200, 1, 20_000), fit };
  const format = o.format === 'jpeg' || o.format === 'png' || o.format === 'webp' ? o.format : 'same';
  return { size, format, quality: 85, maxBytes: o.limit === 'kb' ? num(o.maxKb, 100, 5, 50_000) * 1_000 : 0 };
}
