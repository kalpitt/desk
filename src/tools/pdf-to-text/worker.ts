import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { openPdfJs, previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import { extractText, type TextSource } from './extract.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const ranges = parsePages(String(options.pages ?? ''));
  const task = openPdfJs(input.files[0]!.bytes);
  try {
    let doc: TextSource;
    try {
      doc = (await task.promise) as unknown as TextSource;
    } catch (err) {
      throw new ToolError(err instanceof Error && err.name === 'PasswordException' ? 'locked' : 'damaged', 0);
    }
    const text = await extractText(doc, ranges, options.markPages !== false, (done, total) => ctx.progress(done / total));
    if (text.replace(/^Page \d+$/gm, '').trim() === '') return { notice: 'no-text' as const };
    return { text, textExt: 'txt' };
  } finally {
    await task.destroy();
  }
}, previewPdf);
