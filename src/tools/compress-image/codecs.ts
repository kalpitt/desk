// The image encoders: MozJPEG, libwebp and oxipng from jSquash (Squoosh's codecs), compiled to WebAssembly.
// Each WASM file is shipped from this site (wasm-urls.ts) and compiled only when first needed.
// We call the codecs' own glue directly, with the module we compiled, so nothing is fetched from anywhere else.
import mozjpegFactory from '@jsquash/jpeg/codec/enc/mozjpeg_enc.js';
import { defaultOptions as jpegDefaults } from '@jsquash/jpeg/meta.js';
import { initEmscriptenModule } from '@jsquash/jpeg/utils.js';
import initOxipng, { optimise, optimise_raw } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import webpFactory from '@jsquash/webp/codec/enc/webp_enc.js';
import webpSimdFactory from '@jsquash/webp/codec/enc/webp_enc_simd.js';
import { defaultOptions as webpDefaults } from '@jsquash/webp/meta.js';
import { simd } from 'wasm-feature-detect';

/** Raw pixels: 4 bytes (red, green, blue, alpha) per pixel, row by row. */
export interface Pixels {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

/** Compiles a shipped WASM file. The worker fetches it from this site; unit tests read it from disk. */
export type LoadWasm = (url: string) => Promise<WebAssembly.Module>;

/** Where each codec's WASM file is: URLs in the browser (see wasm-urls.ts), paths on disk in unit tests. */
export interface WasmUrls {
  jpeg: string;
  webp: string;
  webpSimd: string;
  oxipng: string;
}

interface EncoderModule {
  encode(data: BufferSource, width: number, height: number, options: object): Uint8Array | null;
}

/** oxipng effort, 0 to 6. 2 is Squoosh's default: most of the saving, a fraction of the time of higher levels. */
const OXIPNG_LEVEL = 2;


export class Codecs {
  private jpeg?: Promise<EncoderModule>;
  private webp?: Promise<EncoderModule>;
  private png?: Promise<unknown>;

  private readonly load: LoadWasm;
  private readonly urls: WasmUrls;

  constructor(load: LoadWasm, urls: WasmUrls) {
    this.load = load;
    this.urls = urls;
  }

  private emscripten(factory: unknown, url: string): Promise<EncoderModule> {
    return this.load(url).then(
      (module) => initEmscriptenModule(factory as never, module) as unknown as Promise<EncoderModule>,
    );
  }

  async encodeJpeg(px: Pixels, quality: number): Promise<Uint8Array> {
    this.jpeg ??= this.emscripten(mozjpegFactory, this.urls.jpeg);
    const m = await this.jpeg;
    const out = m.encode(px.data, px.width, px.height, { ...jpegDefaults, quality });
    if (!out) throw new Error('JPEG encoding failed');
    return out.slice();
  }

  /** `lossless` keeps every pixel exactly (Rotate image, for lossless WebP files); quality then sets effort only. */
  async encodeWebp(px: Pixels, quality: number, lossless = false): Promise<Uint8Array> {
    this.webp ??= simd().then((yes) => (yes ? this.emscripten(webpSimdFactory, this.urls.webpSimd) : this.emscripten(webpFactory, this.urls.webp)));
    const m = await this.webp;
    const out = m.encode(px.data, px.width, px.height, { ...webpDefaults, quality, ...(lossless ? { lossless: 1, exact: 1 } : {}) });
    if (!out) throw new Error('WebP encoding failed');
    return out.slice();
  }

  /** Lossless: the same pixels, stored in fewer bytes. Takes a PNG file or raw pixels. */
  async optimisePng(input: Uint8Array | Pixels): Promise<Uint8Array> {
    this.png ??= this.load(this.urls.oxipng).then((module) => initOxipng(module));
    await this.png;
    const out =
      input instanceof Uint8Array
        ? optimise(input, OXIPNG_LEVEL, false, false)
        : optimise_raw(input.data, input.width, input.height, OXIPNG_LEVEL, false, false);
    return out.slice();
  }
}
