import { ToolError } from '../../shell/errors.ts';
import type { OptionValues, OutputFile, PreviewResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { Codecs, type Pixels } from './codecs.ts';
import { compressImage, LIMITS, type CompressOptions, type Decoder, type Format } from './compress.ts';
import { readHeader } from './header.ts';
import { WASM_URLS } from './wasm-urls.ts';

// WASM comes from this site only (the CSP allows nothing else), compiled as it downloads.
const codecs = new Codecs((url) => WebAssembly.compileStreaming(fetch(url)), WASM_URLS);

function canvas2d(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ToolError('out-of-memory');
  return { canvas, ctx };
}

/** The browser's own decoder. It turns the picture upright using the photo's orientation tag. */
const decoder: Decoder = {
  async decode(bytes, header, fileIndex) {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image', premultiplyAlpha: 'none' });
    } catch {
      throw new ToolError('damaged', fileIndex);
    }
    try {
      if (bitmap.width * bitmap.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
      const { ctx } = canvas2d(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      return { data: img.data, width: img.width, height: img.height } satisfies Pixels;
    } finally {
      bitmap.close();
    }
  },
};

function readOptions(o: OptionValues): CompressOptions {
  const format: Format = o.format === 'jpeg' || o.format === 'webp' ? o.format : 'same';
  return {
    mode: o.mode === 'size' ? 'size' : 'quality',
    quality: Math.min(100, Math.max(1, Number(o.quality) || 75)),
    targetBytes: Math.max(1_000, (Number(o.targetKb) || 100) * 1_000),
    allowShrink: o.allowShrink !== false,
    format,
  };
}

/** Thumbnail for the file list: at most 160 pixels on the longer side, decoded at that size. */
async function preview(file: { bytes: ArrayBuffer }): Promise<PreviewResult> {
  const header = readHeader(file.bytes, 0);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex');
  const scale = Math.min(1, 160 / Math.max(header.width, header.height));
  const bitmap = await createImageBitmap(new Blob([file.bytes]), {
    imageOrientation: 'from-image',
    resizeWidth: Math.max(1, Math.round(header.width * scale)),
    resizeHeight: Math.max(1, Math.round(header.height * scale)),
    resizeQuality: 'medium',
  });
  try {
    const { canvas, ctx } = canvas2d(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return { image: { bytes: await blob.arrayBuffer(), type: 'image/png' } };
  } finally {
    bitmap.close();
  }
}

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const opts = readOptions(options);
  const files: OutputFile[] = [];
  let missed = false;
  for (const [i, f] of input.files.entries()) {
    const n = input.files.length;
    ctx.progress(i / n, { file: i });
    // Steps inside one file, so a single big photo does not jump from 0 to 100%.
    const r = await compressImage(f, i, opts, { codecs, decoder }, (part) => ctx.progress((i + part) / n, { file: i }));
    files.push(r.file);
    missed ||= r.missedTarget;
    ctx.progress((i + 1) / n, { file: i });
  }
  const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
  const after = files.reduce((n, f) => n + f.bytes.byteLength, 0);
  const allUnchanged = files.every((f, i) => f.bytes === input.files[i]?.bytes);
  return {
    files,
    sizes: { before, after },
    ...(missed ? { notice: 'target-missed' as const } : allUnchanged && files.length === 1 ? { notice: 'not-smaller' as const } : {}),
  };
}, preview);
