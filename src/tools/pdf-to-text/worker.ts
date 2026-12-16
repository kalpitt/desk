import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { openPdfJs, previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import { textOfPdf } from './extract.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const ranges = parsePages(String(options.pages ?? ''));
  const task = openPdfJs(input.files[0]!.bytes);
  try {
    const text = await textOfPdf(task, ranges, options.markPages !== false, (done, total) => ctx.progress(done / total));
    if (text.replace(/^Page \d+$/gm, '').trim() === '') return { notice: 'no-text' as const };
    return { text, textExt: 'txt' };
  } finally {
    await task.destroy();
  }
}, previewPdf);
