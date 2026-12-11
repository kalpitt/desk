// The parts of the image tools that need a browser: the WASM codecs fetched from this site, the browser's own
// decoder, and file-list thumbnails. Shared by Compress image and the image converters.
import { ToolError } from '../../shell/errors.ts';
import type { PreviewResult } from '../../shell/types.ts';
import { Codecs, type Pixels } from './codecs.ts';
import { LIMITS, type Decoder } from './pixels.ts';
import { readHeader } from '../../shell/image-header.ts';
import { WASM_URLS } from './wasm-urls.ts';

// WASM comes from this site only (the CSP allows nothing else), compiled as it downloads.
export const codecs = new Codecs((url) => WebAssembly.compileStreaming(fetch(url)), WASM_URLS);

function canvas2d(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ToolError('out-of-memory');
  return { canvas, ctx };
}

/** The browser's own decoder. It turns the picture upright using the photo's orientation tag. */
export const decoder: Decoder = {
  async decode(bytes, header, fileIndex) {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image', premultiplyAlpha: 'none' });
    } catch {
      throw new ToolError('damaged', fileIndex);
    }
    try {
      if (bitmap.width * bitmap.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
      const { canvas, ctx } = canvas2d(bitmap.width, bitmap.height);
      try {
        ctx.drawImage(bitmap, 0, 0);
        const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        return { data: img.data, width: img.width, height: img.height } satisfies Pixels;
      } finally {
        // Let the browser free the canvas's own copy of the pixels now, not whenever it gets round to it.
        canvas.width = canvas.height = 0;
      }
    } finally {
      bitmap.close();
    }
  },
};

/** Thumbnail for the file list: at most 160 pixels on the longer side, decoded at that size. */
export async function preview(file: { bytes: ArrayBuffer }): Promise<PreviewResult> {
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
