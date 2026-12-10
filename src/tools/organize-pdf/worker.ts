import { ToolError } from '../../shell/errors.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf, thumbsPdf } from '../merge-pdf/preview.ts';
import { organizePdf } from './organize.ts';

defineWorker(
  async (input, options, ctx) => {
    if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
    const f = input.files[0]!;
    const r = await organizePdf(f, String(options.order ?? ''), (v) => ctx.progress(v, { file: 0 }));
    ctx.progress(1, { file: 0 });
    const result: ToolResult = {
      files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: r.bytes.byteLength === r.bytes.buffer.byteLength ? (r.bytes.buffer as ArrayBuffer) : r.bytes.slice().buffer }],
    };
    if (r.unchanged) result.notice = 'no-changes';
    else
      result.metrics = [
        { label: 'Pages kept', value: r.kept },
        { label: 'Pages deleted', value: r.deleted },
      ];
    return result;
  },
  previewPdf,
  thumbsPdf,
);
