// Compress PDF, built from permissive parts only (Ghostscript and MuPDF are AGPL; docs/research/libraries-and-licences.md).
// Pages are never turned into pictures, and page contents (the text and drawings) are never rewritten, so text stays
// selectable and sharp. What changes:
// 1. Photos stored as JPEG are made smaller: fewer pixels when they are far bigger than needed, and a lower quality.
//    A new photo is used only if it is clearly smaller.
// 2. Every other compressed part is packed again at the highest setting, and unpacked parts are packed.
// 3. Parts nothing points to any more (left behind by earlier edits) are dropped, and small objects are grouped.
import { Unzlib, zlibSync } from 'fflate';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFObject,
} from '@cantoo/pdf-lib';
import type { Pixels } from '../compress-image/codecs.ts';
import { openPdf } from '../merge-pdf/merge.ts';

export type Level = 'lossless' | 'balanced' | 'strong';

/** Longest side, in pixels, a photo keeps, and the JPEG quality it is saved at. Lossless leaves photos alone. */
export const LEVELS: Record<Level, { maxSide: number; quality: number } | null> = {
  lossless: null,
  // About 150 dots per inch across an A4 page: sharp on screen and fine for ordinary printing.
  balanced: { maxSide: 1800, quality: 72 },
  // About 100 dots per inch across A4: good on screen, a little soft when printed.
  strong: { maxSide: 1200, quality: 55 },
};

export const LIMITS = {
  /** A packed part that would unpack to more than this is left as it is (a bomb, or simply too big to handle). */
  maxUnpackedBytes: 128 * 1024 * 1024,
  /** Photos with more pixels than this are left as they are, so one huge photo cannot use up memory. */
  maxPixels: 50_000_000,
};

/** Photos smaller than this are not worth the time. */
const MIN_PHOTO_BYTES = 20 * 1024;
/** A new photo must be at least this much smaller than the old one, or the old one stays. */
const MIN_SAVING = 0.9;

export interface Codec {
  /** Decode a JPEG exactly as stored: no colour management, no turning by an orientation tag. */
  decodeJpeg(bytes: Uint8Array): Promise<Pixels>;
  encodeJpeg(px: Pixels, quality: number, gray: boolean): Promise<Uint8Array>;
  resize(px: Pixels, width: number, height: number): Promise<Pixels>;
}

export interface ShrinkResult {
  bytes: Uint8Array;
  /** Photos made smaller. */
  photos: number;
}

const N = PDFName.of;

function nameOf(o: PDFObject | undefined): string | undefined {
  return o instanceof PDFName ? o.decodeText() : undefined;
}

/** The stream's filters as names, or null when the filter entry is something unexpected. */
function filters(dict: PDFDict): string[] | null {
  const f = dict.lookup(N('Filter'));
  if (f === undefined) return [];
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) {
    const out: string[] = [];
    for (let i = 0; i < f.size(); i++) {
      const n = nameOf(f.lookup(i));
      if (n === undefined) return null;
      out.push(n);
    }
    return out;
  }
  return null;
}

function num(dict: PDFDict, key: string): number | undefined {
  const v = dict.lookup(N(key));
  return v instanceof PDFNumber ? v.asNumber() : undefined;
}

/** Colour components of a photo's colour space: 3 (RGB), 1 (grey), or null for anything else (CMYK, Lab, indexed...). */
function components(dict: PDFDict): 1 | 3 | null {
  const cs = dict.lookup(N('ColorSpace'));
  const name = nameOf(cs);
  if (name === 'DeviceRGB') return 3;
  if (name === 'DeviceGray') return 1;
  // [/ICCBased stream]: the stream's N says how many components.
  if (cs instanceof PDFArray && cs.size() === 2 && nameOf(cs.lookup(0)) === 'ICCBased') {
    const profile = cs.lookup(1);
    if (profile instanceof PDFStream) {
      const n = num(profile.dict, 'N');
      if (n === 3 || n === 1) return n;
    }
  }
  return null;
}

/** The orientation tag of a JPEG, or 1 when it has none. A PDF ignores the tag, so a turned photo is left alone. */
export function jpegOrientation(b: Uint8Array): number {
  let at = 2;
  while (at + 4 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1] as number;
    if (marker === 0xda || marker === 0xd9) break;
    const len = ((b[at + 2] as number) << 8) | (b[at + 3] as number);
    if (marker === 0xe1 && len >= 16 && String.fromCharCode(...b.subarray(at + 4, at + 8)) === 'Exif') {
      const t = at + 10;
      const le = b[t] === 0x49;
      const u16 = (o: number) => (le ? (b[o] as number) | ((b[o + 1] as number) << 8) : ((b[o] as number) << 8) | (b[o + 1] as number));
      const u32 = (o: number) => (le ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2));
      const ifd = t + u32(t + 4);
      const count = ifd + 2 <= b.length ? u16(ifd) : 0;
      for (let k = 0; k < count; k++) {
        const e = ifd + 2 + k * 12;
        if (e + 10 > b.length) break;
        if (u16(e) === 0x0112) return u16(e + 8);
      }
      return 1;
    }
    at += 2 + len;
  }
  return 1;
}

/** Unpack a Flate stream, giving up (null) past the size limit or on damaged data. */
export function inflateCapped(data: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let size = 0;
  let over = false;
  // PDF Flate data has the zlib wrapper (RFC 1950), not bare Deflate.
  const z = new Unzlib((chunk) => {
    size += chunk.length;
    if (size > LIMITS.maxUnpackedBytes) over = true;
    else parts.push(chunk);
  });
  try {
    for (let at = 0; at < data.length && !over; at += 65536) z.push(data.subarray(at, at + 65536), at + 65536 >= data.length);
  } catch {
    return null;
  }
  if (over) return null;
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Every object reachable from the document's catalog and info. Anything else is left over from earlier edits. */
function reachable(doc: PDFDocument): Set<PDFRef> {
  const seen = new Set<PDFRef>();
  const stack: PDFObject[] = [];
  const { Root, Info } = doc.context.trailerInfo;
  if (Root) stack.push(Root);
  if (Info) stack.push(Info);
  while (stack.length > 0) {
    const o = stack.pop()!;
    if (o instanceof PDFRef) {
      if (seen.has(o)) continue;
      seen.add(o);
      const target = doc.context.lookup(o);
      if (target) stack.push(target);
    } else if (o instanceof PDFDict) {
      for (const [, v] of o.entries()) stack.push(v);
    } else if (o instanceof PDFArray) {
      for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
    } else if (o instanceof PDFStream) {
      stack.push(o.dict);
    }
  }
  return seen;
}

/** Refs used as another image's soft mask or mask: their size must not change. */
function maskRefs(doc: PDFDocument): Set<PDFRef> {
  const out = new Set<PDFRef>();
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFStream)) continue;
    for (const key of ['SMask', 'Mask']) {
      const v = obj.dict.get(N(key));
      if (v instanceof PDFRef) out.add(v);
    }
  }
  return out;
}

async function shrinkPhoto(
  stream: PDFRawStream,
  ref: PDFRef,
  masks: Set<PDFRef>,
  setting: { maxSide: number; quality: number },
  codec: Codec,
): Promise<PDFRawStream | null> {
  const d = stream.dict;
  if (nameOf(d.lookup(N('Subtype'))) !== 'Image') return null;
  const f = filters(d);
  if (!f || f.length !== 1 || f[0] !== 'DCTDecode') return null;
  if (stream.contents.length < MIN_PHOTO_BYTES) return null;
  if (d.lookup(N('ImageMask')) !== undefined || d.lookup(N('Decode')) !== undefined) return null;
  if (num(d, 'BitsPerComponent') !== 8) return null;
  const comps = components(d);
  const width = num(d, 'Width');
  const height = num(d, 'Height');
  if (!comps || !width || !height || width * height > LIMITS.maxPixels) return null;
  if (jpegOrientation(stream.contents) !== 1) return null;

  let px: Pixels;
  try {
    px = await codec.decodeJpeg(stream.contents);
  } catch {
    return null;
  }
  // The JPEG must match what the PDF says about it; otherwise it is left exactly as it is.
  if (px.width !== width || px.height !== height) return null;
  // A photo with a mask, or one used as a mask, keeps its size so the two still line up.
  const fixedSize = masks.has(ref) || d.get(N('SMask')) !== undefined || d.get(N('Mask')) !== undefined;
  const scale = fixedSize ? 1 : Math.min(1, setting.maxSide / Math.max(width, height));
  if (scale < 1) {
    px = await codec.resize(px, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  }
  const out = await codec.encodeJpeg(px, setting.quality, comps === 1);
  if (out.length >= stream.contents.length * MIN_SAVING) return null;
  const dict = d.clone(d.context);
  dict.set(N('Width'), PDFNumber.of(px.width));
  dict.set(N('Height'), PDFNumber.of(px.height));
  // ColorTransform and the like described the old JPEG.
  dict.delete(N('DecodeParms'));
  dict.set(N('Length'), PDFNumber.of(out.length));
  return PDFRawStream.of(dict, out);
}

/** Pack a stream again at the highest Flate setting, or pack it for the first time. Null when that saves nothing. */
function repack(stream: PDFRawStream): PDFRawStream | null {
  const d = stream.dict;
  const type = nameOf(d.lookup(N('Type')));
  // XMP metadata is meant to stay readable by tools that do not unpack streams.
  if (type === 'Metadata' || type === 'XRef' || type === 'ObjStm') return null;
  const f = filters(d);
  if (f === null || f.length > 1) return null;
  let raw: Uint8Array | null;
  if (f.length === 0) {
    // DecodeParms without a filter would be read as belonging to the new filter.
    if (d.get(N('DecodeParms')) !== undefined || stream.contents.length < 64) return null;
    raw = stream.contents;
  } else if (f[0] === 'FlateDecode') {
    raw = inflateCapped(stream.contents);
  } else return null;
  if (!raw) return null;
  const packed = zlibSync(raw, { level: 9 });
  if (packed.length >= stream.contents.length) return null;
  const dict = d.clone(d.context);
  // A predictor (DecodeParms) applies to the unpacked bytes, which are unchanged, so it stays valid.
  dict.set(N('Filter'), N('FlateDecode'));
  dict.set(N('Length'), PDFNumber.of(packed.length));
  return PDFRawStream.of(dict, packed);
}

/**
 * Make a PDF smaller. Returns the original bytes when nothing could be saved, so the result is never bigger.
 * `onProgress` gets a share from 0 to 1.
 */
export async function compressPdf(
  file: { name: string; bytes: ArrayBuffer },
  index: number,
  level: Level,
  codec: Codec,
  onProgress: (share: number) => void = () => {},
): Promise<ShrinkResult> {
  const doc = await openPdf(file, index);
  const setting = LEVELS[level];

  const keep = reachable(doc);
  for (const [ref] of doc.context.enumerateIndirectObjects()) if (!keep.has(ref)) doc.context.delete(ref);

  const masks = maskRefs(doc);
  const streams = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream) as [PDFRef, PDFRawStream][];
  let photos = 0;
  for (const [i, [ref, stream]] of streams.entries()) {
    let next = setting ? await shrinkPhoto(stream, ref, masks, setting, codec) : null;
    if (next) photos++;
    else next = repack(stream);
    if (next) doc.context.assign(ref, next);
    onProgress(((i + 1) / streams.length) * 0.9);
  }

  const out = await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
  onProgress(1);
  if (out.length >= file.bytes.byteLength) return { bytes: new Uint8Array(file.bytes), photos: 0 };
  return { bytes: out, photos };
}
