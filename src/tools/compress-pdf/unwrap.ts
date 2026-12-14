// Some PDFs store a JPEG photo behind extra layers, such as [/ASCII85Decode /DCTDecode]: the JPEG written out as text,
// or packed again with Flate. Compress PDF takes those layers off to reach the JPEG inside. Each decoder here gives up
// (null) on damaged data or past a size limit, so a hostile file cannot use up memory.

/**
 * ASCII85 (PDF 1.7, 7.4.3): groups of five characters "!".."u" give four bytes, "z" gives four zero bytes, "~>" ends.
 * Gives up before allocating when the result could be larger than max bytes: each "z" alone gives four bytes, so a
 * small stream of them could otherwise ask for a very large buffer.
 */
export function ascii85(data: Uint8Array, max: number): Uint8Array | null {
  let zeros = 0;
  for (let i = 0; i < data.length; i++) if (data[i] === 0x7a) zeros++;
  const size = Math.ceil(((data.length - zeros) * 4) / 5) + 4 * zeros;
  if (size > max) return null;
  const out = new Uint8Array(size);
  let n = 0;
  let group = 0;
  let count = 0;
  for (let i = 0; i < data.length; i++) {
    const c = data[i]!;
    if (c === 0x7e) {
      // "~>" ends the data; anything after it is ignored.
      break;
    }
    // White space can appear anywhere.
    if (c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00) continue;
    if (c === 0x7a) {
      if (count !== 0) return null;
      n += 4;
      continue;
    }
    if (c < 0x21 || c > 0x75) return null;
    group = group * 85 + (c - 0x21);
    count++;
    if (count === 5) {
      if (group > 0xffffffff) return null;
      out[n++] = group >>> 24;
      out[n++] = (group >>> 16) & 0xff;
      out[n++] = (group >>> 8) & 0xff;
      out[n++] = group & 0xff;
      group = 0;
      count = 0;
    }
  }
  if (count === 1) return null;
  if (count > 1) {
    // A short last group is padded with "u" (84), and gives count - 1 bytes.
    for (let k = count; k < 5; k++) group = group * 85 + 84;
    if (group > 0xffffffff) return null;
    const bytes = [group >>> 24, (group >>> 16) & 0xff, (group >>> 8) & 0xff, group & 0xff];
    for (let k = 0; k < count - 1; k++) out[n++] = bytes[k]!;
  }
  return out.slice(0, n);
}

function hexValue(c: number): number {
  if (c >= 0x30 && c <= 0x39) return c - 0x30;
  if (c >= 0x41 && c <= 0x46) return c - 0x37;
  if (c >= 0x61 && c <= 0x66) return c - 0x57;
  return -1;
}

/** ASCII hex (PDF 1.7, 7.4.2): two hex digits per byte, white space ignored, ">" ends, a lone last digit is followed by 0. */
export function asciiHex(data: Uint8Array): Uint8Array | null {
  const out = new Uint8Array(Math.ceil(data.length / 2));
  let n = 0;
  let high = -1;
  for (let i = 0; i < data.length; i++) {
    const c = data[i]!;
    if (c === 0x3e) break;
    if (c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00) continue;
    const v = hexValue(c);
    if (v < 0) return null;
    if (high < 0) high = v;
    else {
      out[n++] = (high << 4) | v;
      high = -1;
    }
  }
  if (high >= 0) out[n++] = high << 4;
  return out.slice(0, n);
}

/** Run length (PDF 1.7, 7.4.5). Null past `max` bytes or on damaged data. */
export function runLength(data: Uint8Array, max: number): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let size = 0;
  let i = 0;
  while (i < data.length) {
    const len = data[i++]!;
    if (len === 128) break;
    let part: Uint8Array;
    if (len < 128) {
      if (i + len + 1 > data.length) return null;
      part = data.subarray(i, i + len + 1);
      i += len + 1;
    } else {
      if (i >= data.length) return null;
      part = new Uint8Array(257 - len).fill(data[i++]!);
    }
    size += part.length;
    if (size > max) return null;
    parts.push(part);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
