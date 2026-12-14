import { ToolError } from '../../shell/errors.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { outputBudget } from '../compress-image/pixels.ts';
import type { Turn } from './orient.ts';
import { rotateImage } from './rotate.ts';
import { asBlob } from '../../shell/output-blob.ts';

const TURNS: readonly (Turn | 'upright')[] = ['cw', 'ccw', 'half', 'mirror', 'flip', 'upright'];

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const turn = TURNS.find((t) => t === options.turn) ?? 'cw';
  const keepQuality = options.jpg !== 'pixels';
  const files: OutputFile[] = [];
  const spend = outputBudget();
  let bySetting = false;
  let firstFrame = false;
  const n = input.files.length;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const r = await rotateImage(f, i, { turn, keepQuality }, { codecs, decoder }, (s) => ctx.progress((i + s) / n, { file: i }));
    spend(r.file.bytes.byteLength, i);
    files.push(asBlob(r.file));
    bySetting ||= r.bySetting;
    firstFrame ||= r.firstFrameOnly;
    ctx.progress((i + 1) / n, { file: i });
  }
  const result: ToolResult = { files };
  if (firstFrame) result.notice = 'first-frame';
  else if (bySetting) result.notice = 'turn-setting';
  return result;
}, preview);
