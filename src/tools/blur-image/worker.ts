import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { hideImage, type HideStyle } from './hide.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const style: HideStyle = options.style === 'blur' ? 'blur' : options.style === 'pixelate' ? 'pixelate' : 'black';
  const r = await hideImage(input.files[0]!, 0, String(options.area ?? ''), style, { codecs, decoder }, (s) => ctx.progress(s, { file: 0 }));
  ctx.progress(1, { file: 0 });
  return r.firstFrameOnly ? { files: [r.file], notice: 'first-frame' } : { files: [r.file] };
}, preview);
