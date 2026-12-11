import { ToolError } from '../../shell/errors.ts';
import { parseMarks } from '../../shell/marks.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { FONT_URLS } from '../add-page-numbers/font-urls.ts';
import type { FontFiles } from '../add-page-numbers/numbers.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { annotatePdf } from './annotate.ts';
import { drawTextPicture } from './picture.ts';

let fontFiles: Promise<FontFiles> | undefined;
async function fetchFont(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new ToolError('failed');
  return new Uint8Array(await res.arrayBuffer());
}
const fonts = () => (fontFiles ??= Promise.all([fetchFont(FONT_URLS.latin), fetchFont(FONT_URLS.devanagari)]).then(([latin, devanagari]) => ({ latin, devanagari })));

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  ctx.progress(0, { file: 0 });
  const marks = parseMarks(options.marks);
  const res = await annotatePdf(input.files[0]!, marks, fonts, drawTextPicture, (done, total) => ctx.progress(done / total, { file: 0 }));
  const result: ToolResult = { files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: res.bytes.slice().buffer }] };
  if (res.pictures > 0) result.notice = 'text-picture';
  return result;
}, previewPdf);
