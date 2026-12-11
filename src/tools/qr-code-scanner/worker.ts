import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { readHeader } from '../../shell/image-header.ts';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import readerWasm from 'zxing-wasm/reader/zxing_reader.wasm';
import { report, type Found } from './report.ts';

/** Same cap as Compress image: bigger pictures are refused from their header, before decoding. */
const MAX_PIXELS = 50_000_000;

// The reader's WASM comes from this site only (never its default CDN).
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? new URL(readerWasm, self.location.href).href : prefix + path) },
});

async function pixels(bytes: ArrayBuffer, index: number): Promise<ImageData> {
  const header = readHeader(bytes, index);
  if (header.width * header.height > MAX_PIXELS) throw new ToolError('too-complex', index);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes]), { imageOrientation: 'from-image' });
  } catch {
    throw new ToolError('damaged', index);
  }
  try {
    // The header can disagree with what the decoder made of the file: check the real size too.
    if (bitmap.width * bitmap.height > MAX_PIXELS) throw new ToolError('too-complex', index);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new ToolError('out-of-memory');
    ctx.drawImage(bitmap, 0, 0);
    const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    // Free the canvas's own copy of the pixels now.
    canvas.width = canvas.height = 0;
    return img;
  } finally {
    bitmap.close();
  }
}

defineWorker(async (input, _options, ctx) => {
  if (input.kind !== 'files') throw new ToolError('failed');
  const found: Found[] = [];
  for (const [i, f] of input.files.entries()) {
    const img = await pixels(f.bytes, i);
    const codes = await readBarcodes(img, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 20 });
    found.push({ name: f.name, texts: codes.filter((c) => c.isValid).map((c) => c.text) });
    ctx.progress((i + 1) / input.files.length);
  }
  const total = found.reduce((n, f) => n + f.texts.length, 0);
  return { text: report(found), metrics: [{ label: 'QR codes found', value: total }] };
}, undefined, undefined, undefined, async (frame) => {
  // A quick look at one camera frame. The frame that has a code is then read in full as a normal picture.
  const codes = await readBarcodes(frame, { formats: ['QRCode'], tryHarder: false, maxNumberOfSymbols: 1 });
  return codes.some((c) => c.isValid);
});
