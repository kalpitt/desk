import { ToolError } from '../../shell/errors.ts';
import type { OptionImage } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { signPdf } from './sign.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  ctx.progress(0, { file: 0 });
  const bytes = await signPdf(input.files[0]!, (options.signature ?? null) as OptionImage, Number(options.page), String(options.area ?? ''));
  ctx.progress(1, { file: 0 });
  return { files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes: bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : bytes.slice().buffer }] };
}, previewPdf);
