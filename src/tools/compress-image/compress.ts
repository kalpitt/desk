// Compress image: the decisions, kept apart from the browser's decoder so unit tests can run them in Node.
// One image at a time: decode, encode with the chosen settings, and keep the result only if it is smaller.
import { Pica } from 'pica/pica_main';
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import type { Codecs, Pixels } from './codecs.ts';
import { readHeader, type ImageKind } from '../../shell/image-header.ts';
import { hasTransparency, LIMITS, onWhite, type Decoder } from './pixels.ts';
import { stripMetadata } from '../remove-photo-metadata/strip.ts';

export { hasTransparency, LIMITS, onColour, onWhite, type Decoder, type Rgb } from './pixels.ts';

export type Format = 'same' | 'jpeg' | 'webp';

export interface CompressOptions {
  mode: 'quality' | 'size';
  /** 1 to 100, for JPG and WebP. */
  quality: number;
  /** Bytes. Used in "size" mode. */
  targetBytes: number;
  /** In "size" mode, the picture may also get fewer pixels when lower quality alone is not enough. */
  allowShrink: boolean;
  format: Format;
}

export interface Compressed {
  file: OutputFile;
  /** In "size" mode: the result is still bigger than the target. */
  missedTarget: boolean;
}

/** Quality used once the picture is being made smaller in pixels to reach a size. */
const SHRINK_QUALITY = 70;

const MIME: Record<ImageKind, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT: Record<ImageKind, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };

// Plain JavaScript resizing only: pica's own workers would come from blob: URLs, which the CSP blocks.
const pica = new Pica({ features: ['js'] });

/** High-quality resize (Lanczos), bigger or smaller. Also used by Resize image. */
export async function resizePixels(px: Pixels, width: number, height: number): Promise<Pixels> {
  const out = await pica.resizeBuffer({ src: px.data, width: px.width, height: px.height, toWidth: width, toHeight: height });
  return { data: new Uint8ClampedArray(out.buffer as ArrayBuffer, out.byteOffset, out.byteLength), width, height };
}

/** Encodes one image in the output format. PNG is lossless, so `quality` only applies to JPG and WebP. */
function encoder(kind: ImageKind, codecs: Codecs): (px: Pixels, quality: number) => Promise<Uint8Array> {
  if (kind === 'jpeg') return (px, q) => codecs.encodeJpeg(px, q);
  if (kind === 'webp') return (px, q) => codecs.encodeWebp(px, q);
  return (px) => codecs.optimisePng(px);
}

/** Highest quality from 10 to 95 whose file fits in `target` bytes, by halving the range: at most 7 tries. */
export async function fitByQuality(
  encode: (q: number) => Promise<Uint8Array>,
  target: number,
  onTry: (n: number) => void = () => {},
): Promise<{ bytes: Uint8Array; fits: boolean }> {
  let lo = 10;
  let hi = 95;
  let best: Uint8Array | null = null;
  let smallest: Uint8Array | null = null;
  let tries = 0;
  while (lo <= hi) {
    const q = Math.floor((lo + hi) / 2);
    const bytes = await encode(q);
    onTry(++tries);
    if (!smallest || bytes.byteLength < smallest.byteLength) smallest = bytes;
    if (bytes.byteLength <= target) {
      best = bytes;
      lo = q + 1;
    } else hi = q - 1;
  }
  return best ? { bytes: best, fits: true } : { bytes: smallest as Uint8Array, fits: false };
}

export async function compressImage(
  file: { name: string; bytes: ArrayBuffer },
  fileIndex: number,
  opts: CompressOptions,
  deps: { codecs: Codecs; decoder: Decoder },
  /** How far through this one file the work is, from 0 to below 1: decode, then each encode try. Only ever goes up. */
  onStep: (fraction: number) => void = () => {},
): Promise<Compressed> {
  const header = readHeader(file.bytes, fileIndex);
  // The file as it came, but never with its hidden data: location, camera details and the like are taken out
  // losslessly (the page promises that), keeping only the orientation tag. Without any, the very same bytes come back.
  const original = (missedTarget: boolean): Compressed => {
    const stripped = stripMetadata(file.bytes, fileIndex).bytes;
    const bytes = stripped.byteLength < file.bytes.byteLength ? (stripped.slice().buffer as ArrayBuffer) : file.bytes;
    return { file: { ext: EXT[header.kind], from: fileIndex, type: MIME[header.kind], bytes, before: file.bytes.byteLength }, missedTarget };
  };
  // Checked before decoding, so a hostile header cannot make the browser allocate gigabytes.
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  // Re-encoding an animation would keep only its first frame.
  if (header.animated) return original(opts.mode === 'size' && file.bytes.byteLength > opts.targetBytes);

  const outKind: ImageKind = opts.format === 'same' ? header.kind : opts.format;
  const encode = encoder(outKind, deps.codecs);
  const done = (bytes: Uint8Array, missedTarget: boolean): Compressed => {
    // Never give back a bigger file than the user started with, unless they asked for another format: then they get
    // that format, since a form that takes only JPG has no use for the PNG.
    if (outKind === header.kind && bytes.byteLength >= file.bytes.byteLength) return original(missedTarget && file.bytes.byteLength > opts.targetBytes);
    const out = bytes.buffer.byteLength === bytes.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer;
    return { file: { ext: EXT[outKind], from: fileIndex, type: MIME[outKind], bytes: out, before: file.bytes.byteLength }, missedTarget };
  };

  // A PNG staying PNG: oxipng works on the file itself, losslessly, keeping every pixel exactly.
  if (outKind === 'png' && header.kind === 'png') {
    let optimised: Uint8Array;
    try {
      optimised = await deps.codecs.optimisePng(new Uint8Array(file.bytes));
    } catch (e) {
      // The header looked right, but the PNG optimiser could not read the rest of the file.
      if (e instanceof ToolError) throw e;
      throw new ToolError('damaged', fileIndex);
    }
    if (opts.mode === 'quality' || optimised.byteLength <= opts.targetBytes || !opts.allowShrink) {
      return done(optimised, opts.mode === 'size' && optimised.byteLength > opts.targetBytes);
    }
  }

  let px = await deps.decoder.decode(file.bytes, header, fileIndex);
  if (px.width * px.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  if (outKind === 'jpeg' && hasTransparency(px)) px = onWhite(px);
  onStep(0.15);

  if (opts.mode === 'quality') return done(await encode(px, opts.quality), false);

  // Size mode: first the best quality that fits, then, if allowed, fewer pixels. PNG has no quality to lower.
  const first =
    outKind === 'png'
      ? { bytes: await encode(px, 0), fits: false }
      : await fitByQuality((q) => encode(px, q), opts.targetBytes, (n) => onStep(0.15 + 0.55 * Math.min(1, n / 7)));
  if (first.bytes.byteLength <= opts.targetBytes) return done(first.bytes, false);
  if (first.fits || !opts.allowShrink) return done(first.bytes, !first.fits);

  let smallest = first.bytes;
  // Every smaller size is made from the full picture, never from the last smaller one, so blur does not build up.
  const full = px;
  let scale = 1;
  for (let tries = 0; tries < 12; tries++) {
    // Bytes grow roughly with the pixel count, so scale both sides by the square root of how far off we are.
    scale *= Math.max(0.5, Math.min(0.9, Math.sqrt(opts.targetBytes / smallest.byteLength) * 0.95));
    const width = Math.round(full.width * scale);
    const height = Math.round(full.height * scale);
    if (Math.min(width, height) < LIMITS.minSide) break;
    px = await resizePixels(full, width, height);
    // One encode per step, at a middle quality: from here on, detail comes from pixels rather than quality.
    const bytes = await encode(px, SHRINK_QUALITY);
    onStep(0.7 + 0.25 * ((tries + 1) / 12));
    if (bytes.byteLength <= opts.targetBytes) return done(bytes, false);
    if (bytes.byteLength < smallest.byteLength) smallest = bytes;
  }
  return done(smallest, true);
}
