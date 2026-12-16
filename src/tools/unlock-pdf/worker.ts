import { ToolError } from '../../shell/errors.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { unlockPdf } from './unlock.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const password = String(options.password ?? '');
  const files: OutputFile[] = [];
  let unchanged = false;
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = await unlockPdf(f, i, password);
    if (!r.wasLocked) unchanged = true;
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(r.bytes) }));
    ctx.progress((i + 1) / n, { file: i });
  }
  const result: ToolResult = { files };
  if (unchanged) result.notice = 'not-locked';
  return result;
});
