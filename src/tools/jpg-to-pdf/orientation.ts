// Reads the EXIF orientation tag of a JPEG (1 to 8; 1 means upright). Phones save photos sideways and set this tag
// instead of turning the pixels. A PDF shows the pixels as stored, so photos with another value are turned first.

/** Orientation from the first EXIF block, or 1 when there is none or it cannot be read. */
export function jpegOrientation(bytes: ArrayBuffer | Uint8Array): number {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let at = 2;
  while (at + 4 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1] ?? 0;
    // 0xff before a marker is padding, and TEM / RSTn markers stand alone with no length.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return 1;
    const len = dv.getUint16(at + 2);
    if (len < 2) return 1;
    // APP1 starting with "Exif\0\0".
    if (marker === 0xe1 && at + 10 <= b.length && dv.getUint32(at + 4) === 0x45786966 && dv.getUint16(at + 8) === 0) {
      return fromTiff(dv, at + 10, Math.min(b.length, at + 2 + len));
    }
    at += 2 + len;
  }
  return 1;
}

function fromTiff(dv: DataView, start: number, end: number): number {
  if (start + 8 > end) return 1;
  const order = dv.getUint16(start);
  if (order !== 0x4949 && order !== 0x4d4d) return 1;
  const le = order === 0x4949;
  const ifd = start + dv.getUint32(start + 4, le);
  if (ifd + 2 > end) return 1;
  const count = dv.getUint16(ifd, le);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return 1;
    if (dv.getUint16(entry, le) === 0x0112) {
      // SHORT (type 3), one value.
      if (dv.getUint16(entry + 2, le) !== 3 || dv.getUint32(entry + 4, le) !== 1) return 1;
      const value = dv.getUint16(entry + 8, le);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}
