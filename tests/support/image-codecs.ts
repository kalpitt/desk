// The image tools' encoders and a separate set of decoders, both read from disk, for unit tests in Node.
// Outputs are decoded with jSquash's decoders, not the encoders that wrote them.
import { readFile } from 'node:fs/promises';
import decodeJpeg, { init as initJpegDec } from '@jsquash/jpeg/decode.js';
import { decode as decodePng, init as initPngDec } from '@jsquash/png/decode.js';
import decodeWebp, { init as initWebpDec } from '@jsquash/webp/decode.js';
import { ToolError } from '../../src/shell/errors.ts';
import { Codecs, type Pixels } from '../../src/tools/compress-image/codecs.ts';
import type { Decoder } from '../../src/tools/compress-image/pixels.ts';

export { decodeJpeg, decodePng, decodeWebp };

const compile = async (path: string) => WebAssembly.compile(await readFile(path));
const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url).pathname;

/** The same WASM files the site ships (src/tools/compress-image/wasm-urls.ts), read from disk. */
export const codecs = new Codecs(compile, {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'),
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'),
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm'),
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
});

/** Call once in beforeAll. */
export async function initDecoders(): Promise<void> {
  await initJpegDec(await compile(wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm')));
  await initWebpDec(await compile(wasm('@jsquash/webp/codec/dec/webp_dec.wasm')));
  await initPngDec(await compile(wasm('@jsquash/png/codec/pkg/squoosh_png_bg.wasm')));
}

/** Stand-in for the browser's decoder. Like the worker's, a file it cannot read is "damaged". */
export const decoder: Decoder = {
  async decode(bytes, header, fileIndex) {
    try {
      const img = header.kind === 'jpeg' ? await decodeJpeg(bytes) : header.kind === 'webp' ? await decodeWebp(bytes) : await decodePng(bytes);
      return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
    } catch {
      throw new ToolError('damaged', fileIndex);
    }
  },
};

/** A copy in an ArrayBuffer of its own (a Node Buffer's .buffer can be a shared pool). */
export const buf = (u: Uint8Array) => Uint8Array.from(u).buffer as ArrayBuffer;

/** "code@file" for a ToolError, "ok" when there was none. */
export async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

/** Mean absolute difference per colour channel, 0 to 255. */
export function difference(a: Pixels, b: { data: ArrayLike<number> }): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) sum += Math.abs((a.data[i + c] as number) - (b.data[i + c] as number));
    n += 3;
  }
  return sum / n;
}

/** Red, green and blue of one pixel. */
export function rgbAt(img: { data: ArrayLike<number>; width: number }, x: number, y: number): [number, number, number] {
  const i = (y * img.width + x) * 4;
  return [img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0];
}
