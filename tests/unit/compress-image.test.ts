// Compress image: real outcomes. Outputs are decoded again with separate decoders (jSquash's, not the encoders
// that wrote them) and checked for size, type, dimensions and pixels. Every image is made up here (AGENTS.md rule 3).
import { readFile } from 'node:fs/promises';
import decodeJpeg, { init as initJpegDec } from '@jsquash/jpeg/decode.js';
import { decode as decodePng, init as initPngDec } from '@jsquash/png/decode.js';
import decodeWebp, { init as initWebpDec } from '@jsquash/webp/decode.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { Codecs } from '../../src/tools/compress-image/codecs.ts';
import { compressImage, LIMITS, type CompressOptions, type Decoder } from '../../src/tools/compress-image/compress.ts';
import { jpegOrientation } from '../../src/shell/jpeg-orientation.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { photo } from '../support/images.ts';

const compile = async (path: string) => WebAssembly.compile(await readFile(path));
const wasm = (pkg: string) => new URL(`../../node_modules/${pkg}`, import.meta.url);
// The same WASM files the site ships (src/tools/compress-image/wasm-urls.ts), read from disk.
const codecs = new Codecs(compile, {
  jpeg: wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm').pathname,
  jpegDec: wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm').pathname,
  webp: wasm('@jsquash/webp/codec/enc/webp_enc.wasm').pathname,
  webpSimd: wasm('@jsquash/webp/codec/enc/webp_enc_simd.wasm').pathname,
  oxipng: wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm').pathname,
});

beforeAll(async () => {
  await initJpegDec(await compile(wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm').pathname));
  await initWebpDec(await compile(wasm('@jsquash/webp/codec/dec/webp_dec.wasm').pathname));
  await initPngDec(await compile(wasm('@jsquash/png/codec/pkg/squoosh_png_bg.wasm').pathname));
});

/** Stand-in for the browser's decoder, using jSquash's decoders. Like the worker's, a file it cannot read is "damaged". */
const decoder: Decoder = {
  async decode(bytes, header, fileIndex) {
    try {
      const img = header.kind === 'jpeg' ? await decodeJpeg(bytes) : header.kind === 'webp' ? await decodeWebp(bytes) : await decodePng(bytes);
      return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
    } catch {
      throw new ToolError('damaged', fileIndex);
    }
  },
};
const deps = { codecs, decoder };

/** A copy in an ArrayBuffer of its own (a Node Buffer's .buffer can be a shared pool). */
const buf = (u: Uint8Array) => Uint8Array.from(u).buffer as ArrayBuffer;
const opts = (o: Partial<CompressOptions> = {}): CompressOptions => ({ mode: 'quality', quality: 75, targetBytes: 100_000, allowShrink: true, format: 'same', ...o });

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('Compress image', () => {
  it('a photo that cannot get smaller still loses its location and camera details, and keeps its orientation', async () => {
    const tiff = makeExif({ orientation: 6, make: 'Testcam', model: 'Z9', serial: 'SN-000123', lat: [12, 58, 17.76, 'N'], lon: [77, 35, 40.56, 'E'] });
    const input = buf(jpegWithMetadata(await codecs.encodeJpeg(photo(300, 200), 20), tiff));
    const r = await compressImage({ name: 'gps.jpg', bytes: input }, 0, opts({ quality: 95 }), deps);
    const out = Buffer.from(new Uint8Array(r.file.bytes));
    expect(r.file.ext).toBe('jpg');
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength);
    for (const s of ['Testcam', 'SN-000123', 'GPS']) expect(out.includes(Buffer.from(s, 'latin1')), s).toBe(false);
    expect(jpegOrientation(r.file.bytes)).toBe(6);
    // The picture itself is untouched: the same JPEG data, only the metadata blocks are gone.
    expect(await decodeJpeg(r.file.bytes)).toEqual(await decodeJpeg(input));
  });

  it('refuses a picture with too many pixels from its header, before decoding', async () => {
    let decoded = false;
    const watching: Decoder = { decode: async () => ((decoded = true), { data: new Uint8ClampedArray(4), width: 1, height: 1 }) };
    const huge = hostileFiles().find((f) => f.name === 'huge.png')!;
    expect(await errorOf(compressImage({ name: 'huge.png', bytes: buf(huge.bytes) }, 2, opts(), { codecs, decoder: watching }))).toBe('too-complex@2');
    expect(decoded).toBe(false);
    // The biggest photo a "50 megapixel" phone saves.
    expect(LIMITS.maxPixels).toBeGreaterThanOrEqual(8192 * 6144);
    expect(LIMITS.maxPixels).toBe(51_000_000);
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(compressImage({ name: f.name, bytes: buf(f.bytes) }, 1, opts(), deps));
      expect(code, f.name).toMatch(/^(damaged|too-complex)@1$/);
    }
  });
});
