// Compress image: real outcomes. Outputs are decoded again with separate decoders (jSquash's, not the encoders
// that wrote them) and checked for size, type, dimensions and pixels. Every image is made up here (AGENTS.md rule 3).
import { readFile } from 'node:fs/promises';
import decodeJpeg, { init as initJpegDec } from '@jsquash/jpeg/decode.js';
import { decode as decodePng, init as initPngDec } from '@jsquash/png/decode.js';
import decodeWebp, { init as initWebpDec } from '@jsquash/webp/decode.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { sniff } from '../../src/shell/sniff.ts';
import { Codecs, type Pixels } from '../../src/tools/compress-image/codecs.ts';
import { compressImage, LIMITS, type CompressOptions, type Decoder } from '../../src/tools/compress-image/compress.ts';
import { readHeader } from '../../src/shell/image-header.ts';
import { MAX_OUTPUT_BYTES, outputBudget } from '../../src/tools/compress-image/pixels.ts';
import { jpegOrientation } from '../../src/shell/jpeg-orientation.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { jpegWithMetadata, makeExif } from '../support/exif.ts';
import { photo, storedPng } from '../support/images.ts';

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

/** Mean absolute difference per colour channel, 0 to 255. */
function difference(a: Pixels, b: { data: ArrayLike<number> }): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) sum += Math.abs((a.data[i + c] as number) - (b.data[i + c] as number));
    n += 3;
  }
  return sum / n;
}

describe('Compress image', () => {
  it('makes a high-quality JPG much smaller, still a JPG of the same size that looks the same', async () => {
    const px = photo(640, 480);
    const input = buf(await codecs.encodeJpeg(px, 98));
    const r = await compressImage({ name: 'वेतन ₹ photo.jpg', bytes: input }, 0, opts({ quality: 70 }), deps);
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength * 0.6);
    expect(r.file.before).toBe(input.byteLength);
    expect(r.file).toMatchObject({ ext: 'jpg', from: 0 });
    expect(r.file.type).toBe('image/jpeg');
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('jpeg');
    const out = await decodeJpeg(r.file.bytes);
    expect([out.width, out.height]).toEqual([640, 480]);
    expect(difference(px, out)).toBeLessThan(12);
  });

  it('lower quality gives a smaller file', async () => {
    const input = buf(await codecs.encodeJpeg(photo(400, 300), 98));
    const high = await compressImage({ name: 'a.jpg', bytes: input }, 0, opts({ quality: 85 }), deps);
    const low = await compressImage({ name: 'a.jpg', bytes: input }, 0, opts({ quality: 30 }), deps);
    expect(low.file.bytes.byteLength).toBeLessThan(high.file.bytes.byteLength);
  });

  it('compresses WebP as WebP', async () => {
    const px = photo(400, 300);
    const input = buf(await codecs.encodeWebp(px, 98));
    const r = await compressImage({ name: 'a.webp', bytes: input }, 0, opts({ quality: 60 }), deps);
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('webp');
    const out = await decodeWebp(r.file.bytes);
    expect([out.width, out.height]).toEqual([400, 300]);
  });

  it('shrinks a PNG losslessly: every pixel, including transparency, stays exactly the same', async () => {
    const px = photo(300, 200, true);
    const input = storedPng(px);
    const r = await compressImage({ name: 'shot.png', bytes: input }, 0, opts({ quality: 10 }), deps);
    expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength);
    expect(r.file.ext).toBe('png');
    const out = await decodePng(r.file.bytes);
    expect([out.width, out.height]).toEqual([300, 200]);
    expect(Buffer.from(out.data.buffer).equals(Buffer.from(px.data.buffer))).toBe(true);
  });

  it('saving a transparent PNG as JPG puts the see-through parts on white', async () => {
    const px = photo(200, 100, true);
    const r = await compressImage({ name: 'logo.png', bytes: storedPng(px) }, 0, opts({ format: 'jpeg', quality: 90 }), deps);
    expect(r.file.ext).toBe('jpg');
    const out = await decodeJpeg(r.file.bytes);
    const at = (x: number, y: number) => Array.from(out.data.subarray((y * 200 + x) * 4, (y * 200 + x) * 4 + 3));
    for (const v of at(10, 50)) expect(v).toBeGreaterThan(245);
  });

  it('saves as WebP when asked, keeping transparency', async () => {
    const px = photo(200, 100, true);
    const r = await compressImage({ name: 'logo.png', bytes: storedPng(px) }, 0, opts({ format: 'webp', quality: 80 }), deps);
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('webp');
    const out = await decodeWebp(r.file.bytes);
    expect(out.data[(50 * 200 + 10) * 4 + 3]).toBe(0);
    expect(out.data[(50 * 200 + 150) * 4 + 3]).toBe(255);
  });

  it('never gives back a bigger file: an already small JPG comes back unchanged', async () => {
    const input = buf(await codecs.encodeJpeg(photo(300, 200), 20));
    const r = await compressImage({ name: 'tiny.jpg', bytes: input }, 0, opts({ quality: 95 }), deps);
    expect(r.file.bytes).toBe(input);
    expect(r.file).toMatchObject({ ext: 'jpg', from: 0 });
    expect(r.missedTarget).toBe(false);
  });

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

  it('a format the user asked for is kept even when the file comes out bigger', async () => {
    // A tiny, flat PNG: as a JPG it is bigger, but a form that only takes JPG needs the JPG.
    const flat = { data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 };
    const input = await codecs.optimisePng(new Uint8Array(storedPng(flat)));
    const r = await compressImage({ name: 'flat.png', bytes: buf(input) }, 0, opts({ format: 'jpeg', quality: 95 }), deps);
    expect(r.file.ext).toBe('jpg');
    expect(sniff(new Uint8Array(r.file.bytes))).toBe('jpeg');
  });

  describe('Size in KB', () => {
    it('reaches the size with quality alone when it can, keeping every pixel of the picture size', async () => {
      const input = buf(await codecs.encodeJpeg(photo(800, 600), 98));
      const target = Math.round(input.byteLength * 0.3);
      const r = await compressImage({ name: 'form.jpg', bytes: input }, 0, opts({ mode: 'size', targetBytes: target }), deps);
      expect(r.missedTarget).toBe(false);
      expect(r.file.bytes.byteLength).toBeLessThanOrEqual(target);
      // The highest quality that fits: not far below the target.
      expect(r.file.bytes.byteLength).toBeGreaterThan(target * 0.6);
      const out = await decodeJpeg(r.file.bytes);
      expect([out.width, out.height]).toEqual([800, 600]);
    });

    it('makes the picture smaller in pixels when quality alone is not enough, keeping its shape', async () => {
      const input = buf(await codecs.encodeJpeg(photo(1200, 900), 95));
      const steps: number[] = [];
      const r = await compressImage({ name: 'form.jpg', bytes: input }, 0, opts({ mode: 'size', targetBytes: 8_000 }), deps, (f) => steps.push(f));
      // Progress inside one file: several steps, only going up, never reaching 1 before the file is done.
      expect(steps.length).toBeGreaterThan(5);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
      expect(Math.max(...steps)).toBeLessThan(1);
      expect(r.missedTarget).toBe(false);
      expect(r.file.bytes.byteLength).toBeLessThanOrEqual(8_000);
      const out = await decodeJpeg(r.file.bytes);
      expect(out.width).toBeLessThan(1200);
      expect(out.width / out.height).toBeCloseTo(4 / 3, 1);
    });

    it('with shrinking off, gives the smallest file it can and says the size was missed', async () => {
      const input = buf(await codecs.encodeJpeg(photo(1200, 900), 95));
      const r = await compressImage({ name: 'form.jpg', bytes: input }, 0, opts({ mode: 'size', targetBytes: 8_000, allowShrink: false }), deps);
      expect(r.missedTarget).toBe(true);
      expect(r.file.bytes.byteLength).toBeGreaterThan(8_000);
      expect(r.file.bytes.byteLength).toBeLessThan(input.byteLength);
      const out = await decodeJpeg(r.file.bytes);
      expect(out.width).toBe(1200);
    });

    it('shrinks a PNG in pixels to reach the size, and it stays a PNG', async () => {
      const input = storedPng(photo(600, 400));
      const r = await compressImage({ name: 'shot.png', bytes: input }, 0, opts({ mode: 'size', targetBytes: 60_000 }), deps);
      expect(r.missedTarget).toBe(false);
      expect(r.file.bytes.byteLength).toBeLessThanOrEqual(60_000);
      expect(sniff(new Uint8Array(r.file.bytes))).toBe('png');
    });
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

  it('a cut-off WebP is refused from its header, before any decoder sees it', async () => {
    const whole = await codecs.encodeWebp(photo(200, 200), 80);
    const never = { decode: async () => Promise.reject(new Error('the decoder should not be called')) };
    for (const cut of [40, 120, whole.length - 1]) {
      expect(await errorOf(compressImage({ name: 'cut.webp', bytes: buf(whole.subarray(0, cut)) }, 0, opts(), { codecs, decoder: never }))).toBe('damaged@0');
    }
  });

  it('a truncated JPG is reported as damaged, naming the file', async () => {
    const whole = await codecs.encodeJpeg(photo(200, 200), 90);
    for (const cut of [3, 20, 200]) {
      expect(await errorOf(compressImage({ name: 'cut.jpg', bytes: buf(whole.subarray(0, cut)) }, 0, opts(), deps))).toBe('damaged@0');
    }
  });

  it('says which file each output was made from, so ToolShell can name it', async () => {
    const r = await compressImage({ name: 'logo.png', bytes: storedPng(photo(20, 10)) }, 3, opts({ format: 'webp' }), deps);
    expect(r.file).toMatchObject({ ext: 'webp', from: 3 });
  });
});

describe('Image header', () => {
  it('reads the size of JPG, PNG and WebP (lossy and lossless) without decoding', async () => {
    const px = photo(123, 45);
    expect(readHeader(buf(await codecs.encodeJpeg(px, 80)), 0)).toEqual({ kind: 'jpeg', width: 123, height: 45, animated: false });
    expect(readHeader(storedPng(px), 0)).toEqual({ kind: 'png', width: 123, height: 45, animated: false });
    expect(readHeader(buf(await codecs.encodeWebp(px, 80)), 0)).toMatchObject({ kind: 'webp', width: 123, height: 45, animated: false });
    expect(readHeader(buf(await codecs.encodeWebp(photo(123, 45, true), 80)), 0)).toMatchObject({ kind: 'webp', width: 123, height: 45 });
  });

  it('finds the frame size after an EXIF block and marks animations', () => {
    // FFD8, an APP1 (EXIF) block of 20 bytes, then a baseline frame header for 640 x 480.
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 20, ...new Array(18).fill(0), 0xff, 0xc0, 0, 17, 8, 0x01, 0xe0, 0x02, 0x80, 3]);
    expect(readHeader(buf(jpg), 0)).toMatchObject({ kind: 'jpeg', width: 640, height: 480 });

    const apng = new Uint8Array(storedPng(photo(4, 4)));
    // Put an acTL chunk right after IHDR (8 + 25 bytes in).
    const actl = Buffer.from([0, 0, 0, 8, ...Buffer.from('acTL'), 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    const animated = Buffer.concat([apng.subarray(0, 33), actl, apng.subarray(33)]);
    expect(readHeader(buf(animated), 0).animated).toBe(true);
  });

  it('gives an animated image back unchanged instead of keeping one frame', async () => {
    const apng = new Uint8Array(storedPng(photo(40, 40)));
    const actl = Buffer.from([0, 0, 0, 8, ...Buffer.from('acTL'), 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    const animated = buf(Buffer.concat([apng.subarray(0, 33), actl, apng.subarray(33)]));
    const r = await compressImage({ name: 'moving.png', bytes: animated }, 0, opts(), deps);
    expect(r.file.bytes).toBe(animated);
  });
});

describe('Batch output cap', () => {
  it('lets a batch hold up to the cap, then stops it at the file that passes it', () => {
    expect(MAX_OUTPUT_BYTES).toBe(600_000_000);
    const spend = outputBudget(1000);
    spend(600, 0);
    spend(400, 1);
    let err: unknown = null;
    try {
      spend(1, 2);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ToolError);
    expect((err as ToolError).code).toBe('too-complex');
    expect((err as ToolError).fileIndex).toBe(2);
  });
});

describe('Compress image: damaged PNG', () => {
  it('a PNG with a good header but broken picture data counts as damaged, naming the file', async () => {
    const png = new Uint8Array(storedPng(photo(64, 64)));
    // Overwrite the middle of the picture data, after the header and before the end chunk.
    png.fill(0xab, 200, png.length - 40);
    expect(await errorOf(compressImage({ name: 'broken.png', bytes: buf(png) }, 3, opts(), deps))).toBe('damaged@3');
  });
});
