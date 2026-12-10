// Builds made-up ZIP files byte by byte, including broken and hostile ones, for the Extract ZIP tests.
import { deflateRawSync } from 'node:zlib';
import { crc32 } from '../../src/tools/extract-zip/unzip.ts';

export interface ZipItem {
  /** Name bytes as stored, or a string written as UTF-8. */
  name: string | Uint8Array;
  data?: Uint8Array | string;
  /** 0 stored, 8 deflate (default), anything else is written as given with the data stored. */
  method?: number;
  flags?: number;
  /** Set the UTF-8 name flag (default true for string names). */
  utf8?: boolean;
  madeBy?: number;
  external?: number;
  /** Extra field for the central directory entry. */
  extra?: Uint8Array;
  /** Overrides written into the central directory. */
  size?: number;
  packedSize?: number;
  crc?: number;
  /** Point this item's central entry at the local header of an earlier item (overlap ZIP bomb). */
  sameAs?: number;
}

const enc = new TextEncoder();

export function makeZip(items: readonly ZipItem[]): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const item of items) {
    const name = typeof item.name === 'string' ? enc.encode(item.name) : item.name;
    const raw = typeof item.data === 'string' ? enc.encode(item.data) : (item.data ?? new Uint8Array());
    const method = item.method ?? 8;
    const packed = method === 8 ? deflateRawSync(raw) : Buffer.from(raw);
    const crc = item.crc ?? crc32(raw);
    const flags = (item.flags ?? 0) | ((item.utf8 ?? typeof item.name === 'string') ? 0x800 : 0);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const at = item.sameAs === undefined ? offset : (offsets[item.sameAs] as number);
    offsets.push(at);
    if (item.sameAs === undefined) {
      locals.push(local, Buffer.from(name), packed);
      offset += 30 + name.length + packed.length;
    }
    const extra = Buffer.from(item.extra ?? new Uint8Array());
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(((item.madeBy ?? 0) << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(item.packedSize ?? packed.length, 20);
    central.writeUInt32LE(item.size ?? raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt32LE(item.external ?? 0, 38);
    central.writeUInt32LE(at, 42);
    centrals.push(central, Buffer.from(name), extra);
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(items.length, 8);
  end.writeUInt16LE(items.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
