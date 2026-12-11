import { ToolError } from '../../shell/errors.ts';
import { sniff } from '../../shell/sniff.ts';
import type { OptionImage, OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { readHeader } from '../../shell/image-header.ts';
import { LIMITS, outputBudget } from '../compress-image/pixels.ts';
import { asBlob } from '../../shell/output-blob.ts';
import { EXT, MIME, saveLike } from '../compress-image/save.ts';
import { parseColour } from '../compress-image/convert.ts';
import type { Place } from './layout.ts';
import { drawWatermark, loadFonts } from './render.ts';

const PLACES: readonly Place[] = ['center', 'tiled', 'bottom-right', 'bottom-left', 'top-right', 'top-left'];
/** Longest side a logo is decoded at: more is never needed for a mark on a 50-megapixel photo. */
const LOGO_MAX_SIDE = 4_000;

async function readLogo(logo: OptionImage): Promise<ImageBitmap> {
  if (!logo || logo.bytes.byteLength === 0) throw new ToolError('bad-logo');
  const kind = sniff(new Uint8Array(logo.bytes, 0, Math.min(1024, logo.bytes.byteLength)));
  if (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') throw new ToolError('bad-logo');
  let header;
  try {
    header = readHeader(logo.bytes, 0);
  } catch {
    throw new ToolError('bad-logo');
  }
  // A small file can claim 50,000 x 50,000 pixels: refuse it before anything decodes it.
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('bad-logo');
  const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(header.width, header.height));
  try {
    return await createImageBitmap(new Blob([logo.bytes]), {
      imageOrientation: 'from-image',
      resizeWidth: Math.max(1, Math.round(header.width * scale)),
      resizeHeight: Math.max(1, Math.round(header.height * scale)),
      resizeQuality: 'high',
    });
  } catch {
    throw new ToolError('bad-logo');
  }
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
      const header = readHeader(f.bytes, i);
      if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', i);
      const px = await decoder.decode(f.bytes, header, i);
      ctx.progress((i + 0.4) / n, { file: i });
      const marked = drawWatermark(px, opts);
      ctx.progress((i + 0.6) / n, { file: i });
      const bytes = await saveLike(header.kind, new Uint8Array(f.bytes), marked, codecs);
      spend(bytes.byteLength, i);
      // Into a Blob at once, so a batch of big photos never sits in this worker's memory together.
      files.push(asBlob({ ext: EXT[header.kind], from: i, type: MIME[header.kind], bytes: bytes.slice().buffer, before: f.bytes.byteLength }));
      firstFrame ||= header.animated;
      ctx.progress((i + 1) / n, { file: i });
    }
  } finally {
    logo?.close();
  }
  const result: ToolResult = { files };
  if (firstFrame) result.notice = 'first-frame';
  return result;
}, preview);
