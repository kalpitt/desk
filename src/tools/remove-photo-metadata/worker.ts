import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { preview } from '../compress-image/browser.ts';
import { lines } from './report.ts';
import { stripMetadata } from './strip.ts';
import { asBlob, ownBuffer } from '../../shell/output-blob.ts';

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;

defineWorker(async (input, _options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const files: OutputFile[] = [];
  const text: string[] = [];
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = stripMetadata(f.bytes, i);
    // No "before" size: this tool is about what was taken out, not about making the file smaller.
    files.push(asBlob({ ext: EXT[r.kind], from: i, type: MIME[r.kind], bytes: ownBuffer(r.bytes) }));
    if (text.length > 0) text.push('');
    text.push(...lines(f.name, r.report));
    ctx.progress((i + 1) / n, { file: i });
  }
  return { files, text: text.join('\n') };
}, preview);
