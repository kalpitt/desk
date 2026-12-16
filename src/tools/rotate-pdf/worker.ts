import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from './pages.ts';
import { rotatePdf } from './rotate.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const turn = options.turn === '180' ? 180 : options.turn === '270' ? 270 : 90;
  const pages = parsePages(String(options.pages ?? ''));
  const files: OutputFile[] = [];
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = await rotatePdf(f, i, turn, pages);
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(r.bytes) }));
    ctx.progress((i + 1) / n, { file: i });
  }
  return { files };
}, previewPdf);
