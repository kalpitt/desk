import { ToolError } from '../../shell/errors.ts';
import type { OptionValues, OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from './browser.ts';
import { compressImage, type CompressOptions, type Format } from './compress.ts';
import { outputBudget } from './pixels.ts';
import { asBlob, outputSize } from '../../shell/output-blob.ts';

function readOptions(o: OptionValues): CompressOptions {
  const format: Format = o.format === 'jpeg' || o.format === 'webp' ? o.format : 'same';
  return {
    mode: o.mode === 'size' ? 'size' : 'quality',
    quality: Math.min(100, Math.max(1, Number(o.quality) || 75)),
    targetBytes: Math.max(1_000, (Number(o.targetKb) || 100) * 1_000),
    allowShrink: o.allowShrink !== false,
    format,
  };
}

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const opts = readOptions(options);
  const files: OutputFile[] = [];
  let missed = false;
  // Whether every photo came back as it was (Desk returns the original when it cannot make it smaller).
  let allUnchanged = true;
  // A chosen format (JPG to WebP, say) can come out bigger than the photo, so results share the same total cap as the converters.
  const spend = outputBudget();
  for (const [i, f] of input.files.entries()) {
    const n = input.files.length;
    ctx.progress(i / n, { file: i });
    // Steps inside one file, so a single big photo does not jump from 0 to 100%.
    const r = await compressImage(f, i, opts, { codecs, decoder }, (part) => ctx.progress((i + part) / n, { file: i }));
    spend(r.file.bytes.byteLength, i);
    allUnchanged &&= r.file.bytes === f.bytes;
    // Into a Blob at once, so a batch of big photos never sits in this worker's memory together.
    files.push(asBlob(r.file));
    missed ||= r.missedTarget;
    ctx.progress((i + 1) / n, { file: i });
  }
  const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
  const after = files.reduce((n, f) => n + outputSize(f), 0);
  return {
    files,
    sizes: { before, after },
    ...(missed ? { notice: 'target-missed' as const } : allUnchanged && files.length === 1 ? { notice: 'not-smaller' as const } : {}),
  };
}, preview);
