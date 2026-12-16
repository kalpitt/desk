import { ToolError } from '../../shell/errors.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { pdfFonts } from './fonts.ts';
import { addPageNumbers, MAX_START, type Digits, type Format, type Position } from './numbers.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

const POSITIONS: readonly Position[] = ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left'];
const FORMATS: readonly Format[] = ['number', 'of-total', 'page-of-total'];
const SIZES: Record<string, number> = { small: 9, medium: 11, large: 14 };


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
    const r = await addPageNumbers(f, i, opts, pdfFonts, (done, total) => ctx.progress((i + done / total) / n, { file: i }));
    if (r.numbered === 0) skippedAll = true;
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(r.bytes) }));
    ctx.progress((i + 1) / n, { file: i });
  }
  const result: ToolResult = { files };
  if (skippedAll) result.notice = 'cover-only';
  return result;
}, previewPdf);
