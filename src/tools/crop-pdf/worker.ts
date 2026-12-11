import { ToolError } from '../../shell/errors.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import { cropPdf } from './crop.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const pages = parsePages(String(options.pages ?? ''));
  ctx.progress(0, { file: 0 });
  const f = input.files[0]!;
  const r = await cropPdf(f, 0, String(options.area ?? ''), pages);
  ctx.progress(1, { file: 0 });
  const result: ToolResult = {
    files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: r.bytes.byteLength === r.bytes.buffer.byteLength ? (r.bytes.buffer as ArrayBuffer) : r.bytes.slice().buffer }],
  };
  if (r.cropped === 0) result.notice = 'whole-page';
  else result.metrics = [{ label: 'Pages cropped', value: r.cropped }];
  return result;
}, previewPdf);
