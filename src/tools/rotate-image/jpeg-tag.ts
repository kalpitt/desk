// Turning a JPG without saving it again: only the EXIF orientation number changes, so every pixel and every
// other byte of the photo stays the same. Browsers, phones and photo apps show the photo turned by that number.
import { ToolError } from '../../shell/errors.ts';
import { orientationOnly } from '../remove-photo-metadata/exif.ts';

/** Where the orientation value sits in the file and in which byte order, or null when the photo has none. */
function findOrientation(b: Uint8Array, fileIndex: number): { at: number; le: boolean } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new ToolError('damaged', fileIndex);
  let at = 2;
  while (at + 4 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1] ?? 0;
    if (marker === 0xda || marker === 0xd9) return null;
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    const len = dv.getUint16(at + 2);
    if (len < 2 || at + 2 + len > b.length) throw new ToolError('damaged', fileIndex);
    if (marker === 0xe1 && len >= 16 && dv.getUint32(at + 4) === 0x45786966 && dv.getUint16(at + 8) === 0) {
      const tiff = at + 10;
      const end = at + 2 + len;
      const order = dv.getUint16(tiff);
      if (order !== 0x4949 && order !== 0x4d4d) return null;
      const le = order === 0x4949;
      const ifd = tiff + dv.getUint32(tiff + 4, le);
      if (ifd + 2 > end) return null;
      const count = dv.getUint16(ifd, le);
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > end) return null;
        // Orientation, type SHORT, one value.
        if (dv.getUint16(entry, le) === 0x0112 && dv.getUint16(entry + 2, le) === 3 && dv.getUint32(entry + 4, le) === 1) {
          return { at: entry + 8, le };
        }
      }
      return null;
    }
    at += 2 + len;
  }
  throw new ToolError('damaged', fileIndex);
}

/** A copy of the JPG with its orientation set to `orientation` (1 to 8). Adds a small EXIF block when it has none. */
export function setJpegOrientation(bytes: Uint8Array, orientation: number, fileIndex: number): Uint8Array {
  const found = findOrientation(bytes, fileIndex);
  if (found) {
    const out = bytes.slice();
    new DataView(out.buffer).setUint16(found.at, orientation, found.le);
    return out;
  }
  // No orientation yet: put an EXIF block holding only the orientation straight after the start marker, before any
  // other EXIF block, so readers find this one first. The rest of the file follows unchanged.
  const tiff = orientationOnly(orientation);
  const body = new Uint8Array(6 + tiff.length);
  body.set([0x45, 0x78, 0x69, 0x66, 0, 0]);
  body.set(tiff, 6);
  const app1 = new Uint8Array(4 + body.length);
  app1.set([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]);
  app1.set(body, 4);
  const out = new Uint8Array(bytes.length + app1.length);
  out.set(bytes.subarray(0, 2));
  out.set(app1, 2);
  out.set(bytes.subarray(2), 2 + app1.length);
  return out;
}
