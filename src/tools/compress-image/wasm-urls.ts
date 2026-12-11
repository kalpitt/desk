// The codecs' WASM files, shipped unchanged from this site by the build (`import url from '...wasm'` gives the URL).
// Kept out of codecs.ts so unit tests can load the same files from disk instead.
import mozjpegDecWasm from '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm';
import mozjpegWasm from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm';
// This .wasm has its own .d.ts next to it, which hides the build's "default export is the URL" typing.
import * as oxipngWasmFile from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm';
import webpWasm from '@jsquash/webp/codec/enc/webp_enc.wasm';
import webpSimdWasm from '@jsquash/webp/codec/enc/webp_enc_simd.wasm';
import type { WasmUrls } from './codecs.ts';

export const WASM_URLS: WasmUrls = {
  jpeg: mozjpegWasm,
  jpegDec: mozjpegDecWasm,
  webp: webpWasm,
  webpSimd: webpSimdWasm,
  oxipng: (oxipngWasmFile as unknown as { default: string }).default,
};
