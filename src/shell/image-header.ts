// Reads an image's size and a few facts from its header, without decoding it.
// Run before any decoder sees the file, so a hostile header (50,000 x 50,000 pixels) is refused before memory is used.
import { ToolError } from './errors.ts';
import { sniff } from './sniff.ts';

export type ImageKind = 'jpeg' | 'png' | 'webp';

export interface ImageHeader {
  kind: ImageKind;
  width: number;
  height: number;
  /** Has frames after the first (APNG, animated WebP). Re-encoding would keep only one, so these are left alone. */
  animated: boolean;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function png(b: Uint8Array, dv: DataView): Omit<ImageHeader, 'kind'> | null {
  if (b.length < 33 || ascii(b, 12, 4) !== 'IHDR') return null;
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  // APNG has an acTL chunk before the first IDAT.
  let animated = false;
  for (let at = 8; at + 8 <= b.length; ) {
    const len = dv.getUint32(at);
    const type = ascii(b, at + 4, 4);
    if (type === 'acTL') animated = true;
    if (type === 'IDAT' || type === 'IEND') break;
    at += 12 + len;
  }
  return { width, height, animated };
}

function jpeg(b: Uint8Array, dv: DataView): Omit<ImageHeader, 'kind'> | null {
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1] ?? 0;
    if (marker === 0xff) {
      at++; // fill byte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    const len = dv.getUint16(at + 2);
    if (len < 2) return null;
    // Start-of-frame markers carry the size: C0-CF except C4 (DHT), C8 (JPG) and CC (DAC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (at + 9 > b.length) return null;
      return { height: dv.getUint16(at + 5), width: dv.getUint16(at + 7), animated: false };
    }
    if (marker === 0xda || marker === 0xd9) return null; // image data before any frame header
    at += 2 + len;
  }
  return null;
}

function webp(b: Uint8Array, dv: DataView): Omit<ImageHeader, 'kind'> | null {
  if (b.length < 30) return null;
  // The RIFF size says how long the file should be. Shorter means it was cut off, and some browsers (Safari)
  // decode a cut-off WebP without an error, or never finish.
  if (dv.getUint32(4, true) + 8 > b.length) return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === 'VP8X') {
    const flags = b[20] ?? 0;
    const width = 1 + ((b[24] ?? 0) | ((b[25] ?? 0) << 8) | ((b[26] ?? 0) << 16));
    const height = 1 + ((b[27] ?? 0) | ((b[28] ?? 0) << 8) | ((b[29] ?? 0) << 16));
    return { width, height, animated: (flags & 0x02) !== 0 };
  }
  if (chunk === 'VP8 ') {
    // Key frame start code 9d 01 2a, then 14-bit width and height.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff, animated: false };
  }
  if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = dv.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, animated: false };
  }
  return null;
}

/** The image's header, or ToolError('damaged') when it cannot be read. */
export function readHeader(bytes: ArrayBuffer | Uint8Array, fileIndex: number): ImageHeader {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const kind = sniff(b.subarray(0, 1024));
  let found: Omit<ImageHeader, 'kind'> | null = null;
  try {
    if (kind === 'png') found = png(b, dv);
    else if (kind === 'jpeg') found = jpeg(b, dv);
    else if (kind === 'webp') found = webp(b, dv);
  } catch {
    found = null; // a length that points past the end of the file
  }
  if (!found || (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') || !(found.width > 0 && found.height > 0)) {
    throw new ToolError('damaged', fileIndex);
  }
  return { kind, ...found };
}
