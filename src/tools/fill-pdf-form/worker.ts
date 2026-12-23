import { ToolError } from '../../shell/errors.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { pdfFonts } from '../add-page-numbers/fonts.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { fillForm, listFields } from './form.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

defineWorker(
  async (input, options, ctx) => {
    if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
    ctx.progress(0, { file: 0 });
    const r = await fillForm(input.files[0]!, String(options.fields ?? ''), options.flatten === true, pdfFonts);
    ctx.progress(1, { file: 0 });
    const result: ToolResult = {
      files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: ownBuffer(r.bytes) }],
      metrics: [{ label: 'Fields filled in', value: r.changed }],
    };
    if (r.viewerDrawn > 0) result.notice = 'viewer-font';
    return result;
  },
  previewPdf,
  undefined,
  listFields,
);
