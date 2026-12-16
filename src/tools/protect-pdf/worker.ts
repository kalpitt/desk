import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { checkPasswords, protectPdf } from './protect.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const password = checkPasswords(String(options.password ?? ''), String(options.again ?? ''));
  const files: OutputFile[] = [];
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const bytes = await protectPdf(f, i, password);
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(bytes) }));
    ctx.progress((i + 1) / n, { file: i });
  }
  return { files };
}, previewPdf);
