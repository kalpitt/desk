import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import readerWasm from 'zxing-wasm/reader/zxing_reader.wasm';
import { report } from './report.ts';
import { MAX_PIXELS, scanPictures } from './scan.ts';

// The reader's WASM comes from this site only (never its default CDN).
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? new URL(readerWasm, self.location.href).href : prefix + path) },
});

/** Decodes one picture with the browser's own decoder (which turns sideways phone photos upright). */
async function decode(bytes: ArrayBuffer, index: number): Promise<ImageData> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' });
  } catch {
    throw new ToolError('damaged', index);
  }
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new ToolError('too-complex', index);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new ToolError('out-of-memory');
      ctx.drawImage(bitmap, 0, 0);
      return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    } finally {
      // Free the canvas's own copy of the pixels, also when drawing fails.
      canvas.width = canvas.height = 0;
    }
  } finally {
    bitmap.close();
  }
}

async function find(img: ImageData): Promise<string[]> {
  const codes = await readBarcodes(img, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 20 });
  return codes.filter((c) => c.isValid).map((c) => c.text);
}

defineWorker(async (input, _options, ctx) => {
  if (input.kind !== 'blobs') throw new ToolError('failed');
  // Pictures stay in the chosen files until their turn: one is read and decoded at a time.
  const pictures = input.files.map((f) => ({ name: f.path, read: () => f.blob.arrayBuffer() }));
  const found = await scanPictures(pictures, { decode, find: (img) => find(img as ImageData) }, (done) => ctx.progress(done));
  const total = found.reduce((n, f) => n + f.texts.length, 0);
  return { text: report(found), metrics: [{ label: 'QR codes found', value: total }] };
}, undefined, undefined, undefined, async (frame) => {
  // A quick look at one camera frame. The frame that has a code is then read in full as a normal picture.
  const codes = await readBarcodes(frame, { formats: ['QRCode'], tryHarder: false, maxNumberOfSymbols: 1 });
  return codes.some((c) => c.isValid);
});
