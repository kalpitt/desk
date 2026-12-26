// QR code scanner, the steps for each picture: read it (one at a time, so a batch never sits in memory together),
// refuse a picture too big from its header before decoding it, decode, and look for codes. Decoding and reading
// codes are passed in (the browser's decoder and zxing-wasm in the worker), so unit tests can run these steps in Node.
import { ToolError } from '../../shell/errors.ts';
import { readHeader } from '../../shell/image-header.ts';
import type { Found } from './report.ts';

/** Same cap as Compress image: bigger pictures are refused from their header, before decoding. */
export const MAX_PIXELS = 51_000_000;

export interface Picture {
  name: string;
  read(): Promise<ArrayBuffer>;
}

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface ScanDeps {
  decode(bytes: ArrayBuffer, index: number): Promise<Pixels>;
  /** The text of each valid QR code in the picture. */
  find(img: Pixels): Promise<string[]>;
}

export async function scanPictures(pictures: readonly Picture[], deps: ScanDeps, progress: (done: number) => void = () => {}): Promise<Found[]> {
  const found: Found[] = [];
  for (const [i, p] of pictures.entries()) {
    let img: Pixels;
    {
      const bytes = await p.read();
      const header = readHeader(bytes, i);
      if (header.width * header.height > MAX_PIXELS) throw new ToolError('too-complex', i);
      img = await deps.decode(bytes, i);
    }
    // The header can disagree with what the decoder made of the file: check the real size too.
    if (img.width * img.height > MAX_PIXELS) throw new ToolError('too-complex', i);
    found.push({ name: p.name, texts: await deps.find(img) });
    progress((i + 1) / pictures.length);
  }
  return found;
}
