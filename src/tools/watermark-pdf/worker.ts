import { ToolError } from '../../shell/errors.ts';
import type { OptionImage, OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { parseColour } from '../compress-image/convert.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import type { Place } from '../watermark-image/layout.ts';
import { logoMark, textMark } from './mark-image.ts';
import { watermarkPdf } from './stamp.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

const PLACES: readonly Place[] = ['center', 'tiled', 'bottom-right', 'bottom-left', 'top-right', 'top-left'];

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const useLogo = options.kind === 'logo';
  const text = String(options.text ?? '').trim();
  if (!useLogo && text === '') throw new ToolError('empty-text');
  const pages = parsePages(String(options.pages ?? ''));
  const [r, g, b] = parseColour(options.colour);
  const colour = `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  const mark = useLogo ? await logoMark((options.logo ?? null) as OptionImage) : await textMark(text, colour);
  const opts = {
    place: PLACES.find((p) => p === options.place) ?? 'center',
    size: Math.min(100, Math.max(5, Number(options.size) || 60)) / 100,
    opacity: Math.min(100, Math.max(5, Number(options.opacity) || 25)) / 100,
    pages,
  };
  const files: OutputFile[] = [];
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const res = await watermarkPdf(f, i, mark, opts, (done, total) => ctx.progress((i + done / total) / n, { file: i }));
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(res.bytes) }));
    ctx.progress((i + 1) / n, { file: i });
  }
  return { files };
}, previewPdf);
