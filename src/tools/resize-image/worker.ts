import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { outputBudget } from '../compress-image/pixels.ts';
import { readOptions, resizeImage } from './resize.ts';
import { asBlob, outputSize } from '../../shell/output-blob.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const opts = readOptions(options);
  const files: OutputFile[] = [];
  const spend = outputBudget();
  let firstFrame = false;
  let missed = false;
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = await resizeImage(f, i, opts, { codecs, decoder }, (part) => ctx.progress((i + part) / n, { file: i }));
    spend(r.file.bytes.byteLength, i);
    files.push(asBlob(r.file));
    firstFrame ||= r.firstFrameOnly;
    missed ||= r.missedTarget;
    ctx.progress((i + 1) / n, { file: i });
  }
  const before = input.files.reduce((s, f) => s + f.bytes.byteLength, 0);
  const after = files.reduce((s, f) => s + outputSize(f), 0);
  const notice = missed ? ('target-missed' as const) : firstFrame ? ('first-frame' as const) : undefined;
  return { files, sizes: { before, after }, ...(notice ? { notice } : {}) };
}, preview);
