// Reads the few EXIF fields people care about (location, camera, date, owner), and writes a tiny EXIF block that
// holds only the orientation. Every read is bounds-checked: a broken block gives fewer findings, never a crash.

export interface Findings {
  location?: { lat: number; lon: number };
  camera?: string | undefined;
  lens?: string | undefined;
  serial?: string | undefined;
  date?: string | undefined;
  software?: string | undefined;
  owner?: string | undefined;
  /** 1 to 8; 1 means upright. */
  orientation: number;
  /** The block holds fields besides the orientation, but none of those above: a title, a comment, camera settings. */
  unnamed?: boolean;
}

/** Most entries read from one directory, so a hostile count cannot loop for long. */
const MAX_ENTRIES = 1_000;

class Reader {
  readonly b: Uint8Array;
  readonly dv: DataView;
  readonly le: boolean;
  constructor(b: Uint8Array, le: boolean) {
    this.b = b;
    this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    this.le = le;
  }
  ok(at: number, n: number) {
    return at >= 0 && at + n <= this.b.length;
  }
  u16(at: number) {
    return this.ok(at, 2) ? this.dv.getUint16(at, this.le) : 0;
  }
  u32(at: number) {
    return this.ok(at, 4) ? this.dv.getUint32(at, this.le) : 0;
  }
}

interface Entry {
  type: number;
  count: number;
  /** Where the value is: inside the entry when it fits in 4 bytes, otherwise at an offset. */
  at: number;
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function readIfd(r: Reader, offset: number): Map<number, Entry> {
  const out = new Map<number, Entry>();
  const count = Math.min(r.u16(offset), MAX_ENTRIES);
  for (let i = 0; i < count; i++) {
    const e = offset + 2 + i * 12;
    if (!r.ok(e, 12)) break;
    const type = r.u16(e + 2);
    const n = r.u32(e + 4);
    const size = (TYPE_SIZE[type] ?? 0) * n;
    if (size === 0 || size > 65_536) continue;
    out.set(r.u16(e), { type, count: n, at: size <= 4 ? e + 8 : r.u32(e + 8) });
  }
  return out;
}

function ascii(r: Reader, e: Entry | undefined): string | undefined {
  if (!e || (e.type !== 2 && e.type !== 7) || !r.ok(e.at, e.count)) return undefined;
  let s = '';
  for (let i = 0; i < e.count; i++) {
    const c = r.b[e.at + i] ?? 0;
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  // Control characters are dropped, so the report shows only plain text.
  s = s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return s === '' ? undefined : s.slice(0, 200);
}

function rationals(r: Reader, e: Entry | undefined): number[] | undefined {
  if (!e || e.type !== 5 || !r.ok(e.at, e.count * 8)) return undefined;
  const out: number[] = [];
  for (let i = 0; i < e.count; i++) {
    const den = r.u32(e.at + i * 8 + 4);
    if (den === 0) return undefined;
    out.push(r.u32(e.at + i * 8) / den);
  }
  return out;
}

function degrees(parts: number[] | undefined, ref: string | undefined, negative: string): number | undefined {
  if (!parts || parts.length < 3) return undefined;
  const v = (parts[0] as number) + (parts[1] as number) / 60 + (parts[2] as number) / 3600;
  if (!Number.isFinite(v)) return undefined;
  return ref?.toUpperCase().startsWith(negative) ? -v : v;
}

/** Reads a TIFF-structured EXIF block (the bytes after "Exif\0\0" in a JPEG, or a PNG/WebP EXIF chunk). */
export function readExif(tiff: Uint8Array): Findings {
  const found: Findings = { orientation: 1 };
  if (tiff.length < 8) return found;
  const order = (tiff[0] ?? 0) * 256 + (tiff[1] ?? 0);
  if (order !== 0x4949 && order !== 0x4d4d) return found;
  const r = new Reader(tiff, order === 0x4949);
  const ifd0 = readIfd(r, r.u32(4));
  const o = ifd0.get(0x0112);
  if (o && o.type === 3) {
    const v = r.u16(o.at);
    if (v >= 1 && v <= 8) found.orientation = v;
  }
  const make = ascii(r, ifd0.get(0x010f));
  const model = ascii(r, ifd0.get(0x0110));
  if (make || model) found.camera = model && make && model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ');
  found.software = ascii(r, ifd0.get(0x0131));
  found.date = ascii(r, ifd0.get(0x0132));
  const owner = [ascii(r, ifd0.get(0x013b)), ascii(r, ifd0.get(0x8298))].filter(Boolean);

  const exifAt = ifd0.get(0x8769);
  if (exifAt) {
    const exif = readIfd(r, r.u32(exifAt.at));
    found.date = ascii(r, exif.get(0x9003)) ?? found.date;
    found.serial = ascii(r, exif.get(0xa431));
    found.lens = ascii(r, exif.get(0xa434));
    const name = ascii(r, exif.get(0xa430));
    if (name) owner.unshift(name);
  }
  if (owner.length > 0) found.owner = owner.join(', ');

  const gpsAt = ifd0.get(0x8825);
  if (gpsAt) {
    const gps = readIfd(r, r.u32(gpsAt.at));
    const lat = degrees(rationals(r, gps.get(2)), ascii(r, gps.get(1)), 'S');
    const lon = degrees(rationals(r, gps.get(4)), ascii(r, gps.get(3)), 'W');
    if (lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) {
      found.location = { lat, lon };
    }
  }
  for (const k of ['software', 'date', 'serial', 'lens'] as const) if (found[k] === undefined) delete found[k];
  const named = Object.keys(found).some((k) => k !== 'orientation' && found[k as keyof Findings] !== undefined);
  if (!named && [...ifd0.keys()].some((tag) => tag !== 0x0112)) found.unnamed = true;
  return found;
}

/** A TIFF block with one entry: the orientation. Big-endian. */
export function orientationOnly(orientation: number): Uint8Array {
  return new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
}
