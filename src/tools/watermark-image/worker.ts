import { ToolError } from '../../shell/errors.ts';
import type { OptionImage, OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { decodeLogo } from '../../shell/decode-small.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { LIMITS, outputBudget } from '../compress-image/pixels.ts';
import { markImage } from './mark.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';
import { parseColour } from '../compress-image/convert.ts';
import type { Place } from './layout.ts';
import { drawWatermark, loadFonts } from './render.ts';

const PLACES: readonly Place[] = ['center', 'tiled', 'bottom-right', 'bottom-left', 'top-right', 'top-left'];
/** Longest side a logo is decoded at: more is never needed for a mark on a 50-megapixel photo. */
const LOGO_MAX_SIDE = 4_000;

async function readLogo(logo: OptionImage): Promise<ImageBitmap> {
  return (await decodeLogo(logo, LOGO_MAX_SIDE, LIMITS.maxPixels)).bitmap;
}

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const useLogo = options.kind === 'logo';
  const text = String(options.text ?? '').trim();
  if (!useLogo && text === '') throw new ToolError('empty-text');
  const logo = useLogo ? await readLogo((options.logo ?? null) as OptionImage) : null;
  if (!useLogo) await loadFonts();
  const [r, g, b] = parseColour(options.colour);
  const opts = {
    text,
    logo,
    place: PLACES.find((p) => p === options.place) ?? 'tiled',
    size: Math.min(100, Math.max(5, Number(options.size) || 30)) / 100,
    opacity: Math.min(100, Math.max(5, Number(options.opacity) || 40)) / 100,
    colour: `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`,
  };
  const files: OutputFile[] = [];
  const spend = outputBudget();
  let firstFrame = false;
  const n = input.files.length;
  try {
    for (const [i, f] of input.files.entries()) {
      ctx.progress(i / n, { file: i });
      const out = await markImage(f, i, (px) => drawWatermark(px, opts), { codecs, decoder }, (step) => ctx.progress((i + step) / n, { file: i }));
      spend(out.bytes.byteLength, i);
      // Into a Blob at once, so a batch of big photos never sits in this worker's memory together.
      files.push(asBlob({ ext: out.ext, from: i, type: out.type, bytes: ownBuffer(out.bytes) }));
      firstFrame ||= out.animated;
      ctx.progress((i + 1) / n, { file: i });
    }
  } finally {
    logo?.close();
  }
  const result: ToolResult = { files };
  if (firstFrame) result.notice = 'first-frame';
  return result;
}, preview);
