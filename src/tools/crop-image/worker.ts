import { ToolError } from '../../shell/errors.ts';
import type { ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { cropImage } from './crop.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const r = await cropImage(input.files[0]!, 0, String(options.area ?? ''), { codecs, decoder }, (s) => ctx.progress(s, { file: 0 }));
  ctx.progress(1, { file: 0 });
  const result: ToolResult = {
    files: [r.file],
    metrics: [
      { label: 'Width in pixels', value: r.width },
      { label: 'Height in pixels', value: r.height },
    ],
  };
  if (r.unchanged) result.notice = 'whole-picture';
  else if (r.firstFrameOnly) result.notice = 'first-frame';
  return result;
}, preview);
