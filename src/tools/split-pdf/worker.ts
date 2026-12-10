import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import { splitPdf, type SplitPlan } from './split.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const f = input.files[0]!;
  const plan: SplitPlan =
    options.mode === 'every'
      ? { mode: 'every', size: Math.min(10_000, Math.max(1, Number(options.every) || 1)) }
      : options.mode === 'pick'
        ? { mode: 'pick', ranges: parsePages(String(options.pick ?? '')) }
        : { mode: 'ranges', ranges: parsePages(String(options.ranges ?? '')) };
  ctx.progress(0.05);
  const parts = await splitPdf(f, 0, plan, (done, total) => ctx.progress(0.05 + 0.95 * (done / total)));
  const files: OutputFile[] = parts.map((p) => ({ ext: 'pdf', from: 0, part: p.label, type: 'application/pdf', bytes: p.bytes.slice().buffer }));
  return { files };
}, previewPdf);
