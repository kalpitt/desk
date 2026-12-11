// Remove photo metadata: takes hidden data out of JPG, PNG and WebP files without touching the picture data.
// The bytes that hold the pixels are copied unchanged; only the blocks around them are dropped.
import { ToolError } from '../../shell/errors.ts';
import { sniff } from '../../shell/sniff.ts';
import { orientationOnly, readExif, type Findings } from './exif.ts';
import { crc32 } from '../../shell/crc32.ts';

export interface Report extends Findings {
  /** Other kinds of hidden data that were present, in plain words. */
  other: string[];
}

export interface Stripped {
  bytes: Uint8Array;
  kind: 'jpeg' | 'png' | 'webp';
  report: Report;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function addOther(r: Report, what: string) {
  if (!r.other.includes(what)) r.other.push(what);
}

// ---- JPEG ----

/** Segments kept: JFIF (APP0), colour profile (APP2 ICC_PROFILE) and Adobe colour data (APP14). */
function keepJpegSegment(marker: number, b: Uint8Array, at: number): boolean {
  if (marker === 0xe0) return ascii(b, at + 4, 4) === 'JFIF';
  if (marker === 0xe2) return ascii(b, at + 4, 11) === 'ICC_PROFILE';
  if (marker === 0xee) return ascii(b, at + 4, 5) === 'Adobe';
  return !(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe;
}

function noteJpegSegment(marker: number, b: Uint8Array, at: number, len: number, r: Report) {
  if (marker === 0xe1 && ascii(b, at + 4, 6) === 'Exif\0\0') {
    // A photo can carry more than one Exif block: a later one fills gaps but never undoes what an earlier one said.
    const exif = readExif(b.subarray(at + 10, at + 2 + len));
    for (const [k, v] of Object.entries(exif) as [keyof typeof exif, unknown][]) {
      if (v === undefined || (k === 'orientation' && v === 1)) continue;
      Object.assign(r, { [k]: v });
    }
  } else if (marker === 0xe1) addOther(r, 'editing details (XMP)');
  else if (marker === 0xed) addOther(r, 'caption and copyright details (IPTC)');
  else if (marker === 0xfe) addOther(r, 'a comment');
  else if (marker === 0xe2 && ascii(b, at + 4, 4) === 'MPF\0') addOther(r, 'extra pictures stored with the photo');
  else addOther(r, 'other app data');
}

function stripJpeg(b: Uint8Array, fileIndex: number): Stripped {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const report: Report = { orientation: 1, other: [] };
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let at = 2;
  let inScan = false;
  let end = -1;
  while (at < b.length) {
    if (inScan) {
      // Entropy-coded data: FF 00 is a data byte and FF D0-D7 are restart markers. Anything else ends the scan.
      const start = at;
      while (at + 1 < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && !((b[at + 1] as number) >= 0xd0 && (b[at + 1] as number) <= 0xd7) && b[at + 1] !== 0xff)) at++;
      if (at + 1 >= b.length) throw new ToolError('damaged', fileIndex);
      parts.push(b.subarray(start, at));
      inScan = false;
      continue;
    }
    if (b[at] !== 0xff || at + 1 >= b.length) throw new ToolError('damaged', fileIndex);
    const marker = b[at + 1] as number;
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0xd9) {
      parts.push(b.subarray(at, at + 2));
      end = at + 2;
      break;
    }
    if (at + 4 > b.length) throw new ToolError('damaged', fileIndex);
    const len = dv.getUint16(at + 2);
    if (len < 2 || at + 2 + len > b.length) throw new ToolError('damaged', fileIndex);
    if (keepJpegSegment(marker, b, at)) parts.push(b.subarray(at, at + 2 + len));
    else noteJpegSegment(marker, b, at, len, report);
    at += 2 + len;
    if (marker === 0xda) inScan = true;
  }
  if (end < 0) throw new ToolError('damaged', fileIndex);
  if (end < b.length && b.subarray(end).some((v) => v !== 0)) addOther(report, 'extra data after the picture');
  if (report.orientation !== 1) {
    // Keep the photo the right way up: a new EXIF block with the orientation and nothing else.
    const tiff = orientationOnly(report.orientation);
    const body = concat([new TextEncoder().encode('Exif'), new Uint8Array(2), tiff]);
    const app1 = concat([new Uint8Array([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
    // After JFIF if there is one, as the JPEG files of cameras have it.
    const jfif = parts[1] && parts[1][1] === 0xe0 ? 2 : 1;
    parts.splice(jfif, 0, app1);
  }
  return { bytes: concat(parts), kind: 'jpeg', report };
}

// ---- PNG ----

/** Chunks that change how the picture looks, or animate it. Everything else (text, dates, EXIF) is dropped. */
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs', 'bKGD', 'acTL', 'fcTL', 'fdAT', 'cICP', 'mDCV', 'cLLI']);

function pngText(b: Uint8Array, at: number, len: number, type: string): string {
  const data = b.subarray(at + 8, at + 8 + len);
  const nul = data.indexOf(0);
  const key = ascii(data, 0, nul < 0 ? Math.min(79, data.length) : Math.min(nul, 79)).replace(/[^\x20-\x7e]/g, '');
  if (type === 'tEXt' && nul >= 0) {
    const value = new TextDecoder('latin1').decode(data.subarray(nul + 1, nul + 1 + 200)).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    return value ? `${key}: ${value}` : key;
  }
  return key;
}

function stripPng(b: Uint8Array, fileIndex: number): Stripped {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const report: Report = { orientation: 1, other: [] };
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let at = 8;
  let ended = false;
  while (at + 12 <= b.length) {
    const len = dv.getUint32(at);
    const type = ascii(b, at + 4, 4);
    if (at + 12 + len > b.length) throw new ToolError('damaged', fileIndex);
    const chunk = b.subarray(at, at + 12 + len);
    if (PNG_KEEP.has(type)) parts.push(chunk);
    else if (type === 'eXIf') Object.assign(report, { ...readExif(b.subarray(at + 8, at + 8 + len)), other: report.other });
    else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      const t = pngText(b, at, len, type);
      addOther(report, t.startsWith('XML:com.adobe.xmp') ? 'editing details (XMP)' : `text: ${t}`);
    } else if (type === 'tIME') addOther(report, 'the date it was last changed');
    else addOther(report, `other data (${type.replace(/[^\x20-\x7e]/g, '?')})`);
    at += 12 + len;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended) throw new ToolError('damaged', fileIndex);
  if (report.orientation !== 1) {
    // PNG viewers that follow eXIf turn the picture: keep that, and nothing else.
    const tiff = orientationOnly(report.orientation);
    parts.splice(2, 0, pngChunk('eXIf', tiff));
  }
  return { bytes: concat(parts), kind: 'png', report };
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

// ---- WebP ----

/** The picture itself, its transparency, animation and colour profile. Anything else (INFO, C2PA, makers' own chunks) is left out. */
const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function stripWebp(b: Uint8Array, fileIndex: number): Stripped {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const report: Report = { orientation: 1, other: [] };
  const end = 8 + dv.getUint32(4, true);
  // Cut short: the file says it is longer than it is.
  if (end > b.length) throw new ToolError('damaged', fileIndex);
  const chunks: Uint8Array[] = [];
  let at = 12;
  let vp8x = -1;
  while (at + 8 <= end) {
    const type = ascii(b, at, 4);
    const len = dv.getUint32(at + 4, true);
    const padded = len + (len & 1);
    if (at + 8 + len > end) throw new ToolError('damaged', fileIndex);
    const chunk = b.slice(at, Math.min(end, at + 8 + padded));
    if (type === 'EXIF') {
      // Some writers keep the "Exif\0\0" prefix from JPEG.
      let data = b.subarray(at + 8, at + 8 + len);
      if (ascii(data, 0, 6) === 'Exif\0\0') data = data.subarray(6);
      Object.assign(report, { ...readExif(data), other: report.other });
    } else if (type === 'XMP ') addOther(report, 'editing details (XMP)');
    else if (WEBP_KEEP.has(type)) {
      if (type === 'VP8X') vp8x = chunks.length;
      chunks.push(chunk);
    } else addOther(report, `other data (${type.replace(/[^\x20-\x7e]/g, '?')})`);
    at += 8 + padded;
  }
  if (chunks.length === 0) throw new ToolError('damaged', fileIndex);
  const keepOrientation = report.orientation !== 1 && vp8x >= 0;
  if (vp8x >= 0) {
    const c = chunks[vp8x] as Uint8Array;
    // Flags: 0x08 EXIF, 0x04 XMP.
    c[8] = ((c[8] as number) & ~0x0c) | (keepOrientation ? 0x08 : 0);
  }
  if (keepOrientation) {
    const tiff = orientationOnly(report.orientation);
    const exif = new Uint8Array(8 + tiff.length);
    exif.set([0x45, 0x58, 0x49, 0x46]);
    new DataView(exif.buffer).setUint32(4, tiff.length, true);
    exif.set(tiff, 8);
    chunks.push(exif);
  }
  const body = concat(chunks);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return { bytes: concat([head, body]), kind: 'webp', report };
}

export function stripMetadata(bytes: ArrayBuffer, fileIndex: number): Stripped {
  const b = new Uint8Array(bytes);
  const kind = sniff(b);
  if (kind === 'jpeg') return stripJpeg(b, fileIndex);
  if (kind === 'png') return stripPng(b, fileIndex);
  if (kind === 'webp' && b.length >= 20) return stripWebp(b, fileIndex);
  throw new ToolError(kind === 'webp' ? 'damaged' : 'wrong-type', fileIndex);
}
