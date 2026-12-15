import { ToolError } from '../../shell/errors.ts';
import type { NoticeCode, OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs } from '../compress-image/browser.ts';
import { resizePixels } from '../compress-image/compress.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { compressPdf, type Codec, type Level } from './shrink.ts';
import { asBlob, outputSize, ownBuffer } from '../../shell/output-blob.ts';

const codec: Codec = {
  decodeJpeg: (b) => codecs.decodeJpeg(b),
  encodeJpeg: (px, q, gray) => codecs.encodeJpeg(px, q, gray),
  resize: resizePixels,
};

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const level: Level = options.level === 'strong' || options.level === 'lossless' ? options.level : 'balanced';
  const files: OutputFile[] = [];
  const n = input.files.length;
  let photos = 0;
  let skipped = 0;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const before = f.bytes.byteLength;
    const r = await compressPdf(f, i, level, codec, (part) => ctx.progress((i + part) / n, { file: i }));
    photos += r.photos;
    skipped += r.skipped;
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(r.bytes), before }));
    ctx.progress((i + 1) / n, { file: i });
  }
  const before = input.files.reduce((s, f) => s + f.bytes.byteLength, 0);
  const after = files.reduce((s, f) => s + outputSize(f), 0);
  const unchanged = files.every((f, i) => outputSize(f) >= (input.files[i]?.bytes.byteLength ?? 0));
  // Never a silent "less than 1% smaller": say why the file barely changed.
  const notice: NoticeCode | undefined =
    skipped > 0 ? 'photos-skipped' : unchanged && files.length === 1 ? 'not-smaller' : after > before * 0.99 ? 'barely-smaller' : undefined;
  return {
    files,
    sizes: { before, after },
    metrics: [{ label: 'Photos made smaller', value: photos }],
    ...(notice ? { notice } : {}),
  };
}, previewPdf);
