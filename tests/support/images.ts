// Made-up test images (AGENTS.md rule 3), shared by the unit and browser tests of the image tools.
import { deflateSync } from 'node:zlib';
import type { Pixels } from '../../src/tools/compress-image/codecs.ts';

/** A made-up "photo": smooth colour gradients with fine noise, like a camera picture. */
export function photo(width: number, height: number, alpha = false): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31 - 0.5) * 24;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = 128 + 100 * Math.sin(x / 37) + noise();
      data[i + 1] = 128 + 100 * Math.cos(y / 23) + noise();
      data[i + 2] = (x + y) % 256;
      data[i + 3] = alpha && x < width / 2 ? 0 : 255;
    }
  }
  return { data, width, height };
}

/** A PNG with no compression at all, so a real optimiser must make it smaller. RGBA, 8 bits. */
export function storedPng(px: Pixels): ArrayBuffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Uint8Array) => {
    let c = 0xffffffff;
    for (const v of b) c = (crcTable[(c ^ v) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, body: Uint8Array) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    Buffer.from(body).copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px.width, 0);
  ihdr.writeUInt32BE(px.height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc(px.height * (1 + px.width * 4));
  for (let y = 0; y < px.height; y++) Buffer.from(px.data.buffer, y * px.width * 4, px.width * 4).copy(raw, y * (1 + px.width * 4) + 1);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 0 })),
    chunk('IEND', new Uint8Array()),
  ]);
  return png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer;
}
