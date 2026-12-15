import { ToolError } from '../../shell/errors.ts';
import { parseMarks } from '../../shell/marks.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { pdfFonts } from '../add-page-numbers/fonts.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { annotatePdf } from './annotate.ts';
import { drawTextPicture } from './picture.ts';
import { ownBuffer } from '../../shell/output-blob.ts';


defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  ctx.progress(0, { file: 0 });
  const marks = parseMarks(options.marks);
  const res = await annotatePdf(input.files[0]!, marks, pdfFonts, drawTextPicture, (done, total) => ctx.progress(done / total, { file: 0 }));
  const result: ToolResult = { files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: ownBuffer(res.bytes) }] };
  if (res.pictures > 0) result.notice = 'text-picture';
  return result;
}, previewPdf);
