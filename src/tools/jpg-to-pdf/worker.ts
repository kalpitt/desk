import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs, decoder, preview } from '../compress-image/browser.ts';
import { imagesToPdf, type Orientation, type PageSize } from './images-to-pdf.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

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
  const bytes = ownBuffer(r.bytes);
  // One page per picture. Not a compression tool, so no "before and after" sizes: the download shows the PDF's size.
  return {
    files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes }],
    metrics: [{ label: 'Pages', value: n }],
    ...(r.firstFrameOnly ? { notice: 'first-frame' as const } : {}),
  };
}, preview);
