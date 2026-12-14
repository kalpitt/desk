// One worker for every image converter: each converter's worker.ts only names the format it saves.
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from './browser.ts';
import { convertImage, parseColour, type Target } from './convert.ts';
import { outputBudget } from './pixels.ts';
import { asBlob, outputSize } from '../../shell/output-blob.ts';

export function convertWorker(target: Target, defaultQuality: number): void {
  defineWorker(async (input, options, ctx) => {
    if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
    const quality = Math.min(100, Math.max(1, Number(options.quality) || defaultQuality));
    const background = parseColour(options.background);
    const files: OutputFile[] = [];
    const spend = outputBudget();
    let firstFrame = false;
    const n = input.files.length;
    for (const [i, f] of input.files.entries()) {
      ctx.progress(i / n, { file: i });
      const r = await convertImage(f, i, target, { quality, background }, { codecs, decoder }, (part) => ctx.progress((i + part) / n, { file: i }));
      spend(r.file.bytes.byteLength, i);
      files.push(asBlob(r.file));
      firstFrame ||= r.firstFrameOnly;
      ctx.progress((i + 1) / n, { file: i });
    }
    const before = input.files.reduce((s, f) => s + f.bytes.byteLength, 0);
    const after = files.reduce((s, f) => s + outputSize(f), 0);
    return { files, sizes: { before, after }, ...(firstFrame ? { notice: 'first-frame' as const } : {}) };
  }, preview);
}
