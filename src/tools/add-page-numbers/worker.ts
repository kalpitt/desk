import { ToolError } from '../../shell/errors.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { FONT_URLS } from './font-urls.ts';
import { addPageNumbers, MAX_START, type Digits, type FontFiles, type Format, type Position } from './numbers.ts';

const POSITIONS: readonly Position[] = ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left'];
const FORMATS: readonly Format[] = ['number', 'of-total', 'page-of-total'];
const SIZES: Record<string, number> = { small: 9, medium: 11, large: 14 };

let fontFiles: Promise<FontFiles> | undefined;
async function fetchFont(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new ToolError('failed');
  return new Uint8Array(await res.arrayBuffer());
}
const fonts = () => (fontFiles ??= Promise.all([fetchFont(FONT_URLS.latin), fetchFont(FONT_URLS.devanagari)]).then(([latin, devanagari]) => ({ latin, devanagari })));

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const opts = {
    position: POSITIONS.find((p) => p === options.position) ?? 'bottom-center',
    format: FORMATS.find((f) => f === options.format) ?? 'number',
    digits: (options.digits === 'devanagari' ? 'devanagari' : 'latin') as Digits,
    start: Math.min(MAX_START, Math.max(0, Math.round(Number(options.start) || 0))),
    skipFirst: options.skipFirst === true,
    size: SIZES[String(options.size)] ?? 11,
  };
  const files: OutputFile[] = [];
  let skippedAll = false;
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = await addPageNumbers(f, i, opts, fonts, (done, total) => ctx.progress((i + done / total) / n, { file: i }));
    if (r.numbered === 0) skippedAll = true;
    files.push({ ext: 'pdf', from: i, type: 'application/pdf', bytes: r.bytes.slice().buffer });
    ctx.progress((i + 1) / n, { file: i });
  }
  const result: ToolResult = { files };
  if (skippedAll) result.notice = 'cover-only';
  return result;
}, previewPdf);
