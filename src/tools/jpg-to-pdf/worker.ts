import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { imagesToPdf, type Orientation, type PageSize } from './images-to-pdf.ts';

const MARGINS: Record<string, number> = { none: 0, small: 10, large: 20 };

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const pageSize: PageSize = options.pageSize === 'letter' || options.pageSize === 'fit' ? options.pageSize : 'a4';
  const orientation: Orientation = options.orientation === 'portrait' || options.orientation === 'landscape' ? options.orientation : 'auto';
  const marginMm = MARGINS[String(options.margin)] ?? 10;
  const n = input.files.length;
  const r = await imagesToPdf(input.files, { pageSize, orientation, marginMm }, { codecs, decoder }, (i, done) =>
    ctx.progress((i + (done ? 1 : 0)) / n, { file: i }),
  );
  const bytes = r.bytes.slice().buffer;
  const before = input.files.reduce((s, f) => s + f.bytes.byteLength, 0);
  return {
    files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes }],
    sizes: { before, after: bytes.byteLength },
    ...(r.firstFrameOnly ? { notice: 'first-frame' as const } : {}),
  };
}, preview);
