import { ToolError } from '../../shell/errors.ts';
import type { NoticeCode, OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs } from '../compress-image/browser.ts';
import { resizePixels } from '../compress-image/compress.ts';
import { previewPdf } from '../merge-pdf/preview.ts';
import { compressPdf, compressPdfToSize, type Codec, type Level } from './shrink.ts';
import { asBlob, outputSize, ownBuffer } from '../../shell/output-blob.ts';

const codec: Codec = {
  decodeJpeg: (b) => codecs.decodeJpeg(b),
  encodeJpeg: (px, q, gray) => codecs.encodeJpeg(px, q, gray),
  resize: resizePixels,
};

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const toSize = options.level === 'size';
  const level: Level = options.level === 'strong' || options.level === 'lossless' ? options.level : 'balanced';
  const targetBytes = Math.max(10_000, (Number(options.targetKb) || 200) * 1_000);
  const files: OutputFile[] = [];
  const n = input.files.length;
  let photos = 0;
  let skipped = 0;
  let missed = false;
  for (const [i, f] of input.files.entries()) {
    ctx.progress(i / n, { file: i });
    const before = f.bytes.byteLength;
    const onPart = (part: number) => ctx.progress((i + part) / n, { file: i });
    const r = toSize ? await compressPdfToSize(f, i, targetBytes, codec, onPart) : await compressPdf(f, i, level, codec, onPart);
    if ('missed' in r && r.missed) missed = true;
    photos += r.photos;
    skipped += r.skipped;
    files.push(asBlob({ ext: 'pdf', from: i, type: 'application/pdf', bytes: ownBuffer(r.bytes), before }));
    ctx.progress((i + 1) / n, { file: i });
  }
  const before = input.files.reduce((s, f) => s + f.bytes.byteLength, 0);
  const after = files.reduce((s, f) => s + outputSize(f), 0);
  const unchanged = files.every((f, i) => outputSize(f) >= (input.files[i]?.bytes.byteLength ?? 0));
  // Never a silent "less than 1% smaller": say why the file barely changed.
  const notice: NoticeCode | undefined = missed
    ? 'target-missed'
    : skipped > 0 ? 'photos-skipped' : unchanged && files.length === 1 ? 'not-smaller' : after > before * 0.99 ? 'barely-smaller' : undefined;
  return {
    files,
    sizes: { before, after },
    metrics: [{ label: 'Photos made smaller', value: photos }],
    ...(notice ? { notice } : {}),
  };
}, previewPdf);
