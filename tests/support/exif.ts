// Builds made-up EXIF blocks for tests (AGENTS.md rule 3): no real camera, place or person.

type Value = { tag: number; type: 2 | 3 | 4 | 5; data: number[] | string };

/** A big-endian TIFF block with IFD0, an EXIF IFD and a GPS IFD. */
export function makeExif(o: { orientation?: number; make?: string; model?: string; date?: string; serial?: string; owner?: string; lat?: [number, number, number, string]; lon?: [number, number, number, string] }): Uint8Array {
  const ifd0: Value[] = [];
  if (o.make) ifd0.push({ tag: 0x010f, type: 2, data: o.make });
  if (o.model) ifd0.push({ tag: 0x0110, type: 2, data: o.model });
  if (o.orientation) ifd0.push({ tag: 0x0112, type: 3, data: [o.orientation] });
  if (o.owner) ifd0.push({ tag: 0x013b, type: 2, data: o.owner });
  const exif: Value[] = [];
  if (o.date) exif.push({ tag: 0x9003, type: 2, data: o.date });
  if (o.serial) exif.push({ tag: 0xa431, type: 2, data: o.serial });
  const gps: Value[] = [];
  if (o.lat) gps.push({ tag: 1, type: 2, data: o.lat[3] }, { tag: 2, type: 5, data: [o.lat[0], 1, o.lat[1], 1, Math.round(o.lat[2] * 100), 100] });
  if (o.lon) gps.push({ tag: 3, type: 2, data: o.lon[3] }, { tag: 4, type: 5, data: [o.lon[0], 1, o.lon[1], 1, Math.round(o.lon[2] * 100), 100] });

  const bytes: number[] = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8];
  const u16 = (v: number) => [(v >> 8) & 255, v & 255];
  const u32 = (v: number) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
  const write = (entries: Value[], at: number): number[] => {
    // Directory, then each value too big to fit in its entry.
    const dir: number[] = [...u16(entries.length)];
    const extra: number[] = [];
    const dataStart = at + 2 + entries.length * 12 + 4;
    for (const v of entries) {
      const raw = typeof v.data === 'string' ? [...new TextEncoder().encode(v.data), 0] : v.type === 3 ? v.data.flatMap(u16) : v.data.flatMap(u32);
      const count = typeof v.data === 'string' ? raw.length : v.type === 5 ? v.data.length / 2 : v.data.length;
      dir.push(...u16(v.tag), ...u16(v.type), ...u32(count));
      if (raw.length <= 4) dir.push(...raw, ...new Array(4 - raw.length).fill(0));
      else {
        dir.push(...u32(dataStart + extra.length));
        extra.push(...raw);
        if (extra.length & 1) extra.push(0);
      }
    }
    dir.push(0, 0, 0, 0);
    return [...dir, ...extra];
  };
  const exifEntry = exif.length ? [{ tag: 0x8769, type: 4 as const, data: [0] }] : [];
  const gpsEntry = gps.length ? [{ tag: 0x8825, type: 4 as const, data: [0] }] : [];
  const all0 = [...ifd0, ...exifEntry, ...gpsEntry].sort((a, b) => a.tag - b.tag);
  bytes.push(...write(all0, 8));
  const setPointer = (tag: number, value: number) => {
    const index = all0.findIndex((v) => v.tag === tag);
    const at = 8 + 2 + index * 12 + 8;
    bytes.splice(at, 4, ...u32(value));
  };
  if (exif.length) {
    setPointer(0x8769, bytes.length);
    bytes.push(...write(exif, bytes.length));
  }
  if (gps.length) {
    setPointer(0x8825, bytes.length);
    bytes.push(...write(gps, bytes.length));
  }
  return new Uint8Array(bytes);
}

/** Puts an EXIF block, plus a comment and an XMP block, right after a JPEG's start marker. */
export function jpegWithMetadata(jpeg: Uint8Array, tiff: Uint8Array, extras = true): Uint8Array {
  const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const enc = (s: string) => [...new TextEncoder().encode(s)];
  const app1 = seg(0xe1, [...enc('Exif'), 0, 0, ...tiff]);
  const more = extras ? [...seg(0xe1, [...enc('http://ns.adobe.com/xap/1.0/'), 0, ...enc('<x:xmpmeta/>')]), ...seg(0xfe, enc('made by a test'))] : [];
  return new Uint8Array([...jpeg.subarray(0, 2), ...app1, ...more, ...jpeg.subarray(2)]);
}
