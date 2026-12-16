// Reads a ZIP file and unpacks it, with limits that stop ZIP bombs before any memory is spent on them.
// Our own reader of the central directory, so every size and offset is checked before a byte is inflated.
// Inflating uses fflate's streaming Inflate, fed in small chunks, so a lying size is caught after at most one chunk.
import { Inflate } from 'fflate';
import { ToolError } from '../../shell/errors.ts';
import { crc32 } from '../../shell/crc32.ts';

export const LIMITS = {
  /** Most items (files and folders) read from one ZIP. */
  maxEntries: 10_000,
  /** Most bytes all files may unpack to together. Same total cap as Split PDF and PDF to JPG. */
  maxTotalBytes: 600_000_000,
  /** A file this big or bigger that unpacks to more than `maxRatio` times its packed size is treated as a ZIP bomb. */
  ratioFloor: 1_000_000,
  maxRatio: 500,
  /** Most bytes the list of items may take. 10,000 items with long names fit in a few MB; more is a hostile file. */
  maxDirectoryBytes: 32_000_000,
};

/**
 * Where the ZIP's bytes come from: an array (tests, small files), or the chosen file read piece by piece in the
 * worker (blobSource), so a 300 MB ZIP is never in memory whole. `read` gives exactly `len` bytes at `at`.
 */
export interface ZipSource {
  size: number;
  read(at: number, len: number): Uint8Array;
}

const asSource = (s: Uint8Array | ZipSource): ZipSource =>
  s instanceof Uint8Array ? { size: s.length, read: (at, len) => s.subarray(at, at + len) } : s;

/** Packed bytes read from the source at a time, then fed to the inflater in CHUNK pieces. */
const READ = 1024 * 1024;

/** Compressed bytes pushed into the inflater at a time. Deflate grows at most about 1,032 times, so one push makes at most about 17 MB. */
const CHUNK = 16 * 1024;

export type LeftOut = 'method' | 'link';

export interface Entry {
  /** Full path inside the ZIP, as stored, made safe to show. */
  path: string;
  /** The file's own name, without folders. */
  name: string;
  method: number;
  crc: number;
  packedSize: number;
  size: number;
  /** Where the packed data starts in the ZIP. */
  dataStart: number;
  /** Set when the file cannot be unpacked here; it is listed but not unpacked. */
  leftOut?: LeftOut;
}

export interface Listing {
  files: Entry[];
  /** Folders in the ZIP, stored ones and those only named in a file's path. */
  folders: number;
}

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const SIG_END64 = 0x06064b50;
const SIG_LOCATOR64 = 0x07064b50;

// The DOS code page old ZIP tools use for names (code page 437), bytes 128 to 255.
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

function cp437(b: Uint8Array): string {
  let s = '';
  for (const byte of b) s += byte < 128 ? String.fromCharCode(byte) : CP437_HIGH[byte - 128];
  return s;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Names flagged UTF-8 are read as UTF-8. Others too when they are valid UTF-8 (the Mac's own ZIP tool does not set the flag), else code page 437. */
function decodeName(b: Uint8Array, flaggedUtf8: boolean): string {
  try {
    return utf8.decode(b);
  } catch {
    return flaggedUtf8 ? new TextDecoder().decode(b) : cp437(b);
  }
}

/** No control characters or direction marks, which could hide a file's real extension ("photo‮gpj.exe"). */
export function safeText(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩]/g, '');
}

/** Longest download name kept, in letters, so it stays far below file system limits (255 bytes on most). */
const MAX_NAME = 80;

/** Shortens a long name by cutting the part before the extension, by letters as people see them. */
export function shortName(name: string): string {
  const letters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name), (g) => g.segment);
  if (letters.length <= MAX_NAME) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
  return letters.slice(0, MAX_NAME - ext.length).join('').trimEnd() + ext;
}

function findEnd(dv: DataView): number {
  const min = Math.max(0, dv.byteLength - 22 - 0xffff);
  for (let i = dv.byteLength - 22; i >= min; i--) {
    if (dv.getUint32(i, true) === SIG_END) return i;
  }
  return -1;
}

function u64(dv: DataView, at: number): number {
  const n = dv.getBigUint64(at, true);
  return n > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(n);
}

/** Reads the list of items in the ZIP. Throws before unpacking anything when the ZIP is damaged, locked or a bomb. */
export function listZip(input: Uint8Array | ZipSource, file: number): Listing {
  const damaged = () => new ToolError('damaged', file);
  const src = asSource(input);
  // The end record sits in the last 22 bytes plus a comment of up to 65,535; the ZIP64 locator 20 bytes before it.
  const tailLen = Math.min(src.size, 22 + 0xffff + 20);
  const tailStart = src.size - tailLen;
  const tail = src.read(tailStart, tailLen);
  const tdv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const end = findEnd(tdv);
  if (end < 0) throw damaged();
  if (tdv.getUint16(end + 4, true) !== 0 || tdv.getUint16(end + 6, true) !== 0) throw damaged(); // split over several disks
  let count = tdv.getUint16(end + 10, true);
  let cdSize = tdv.getUint32(end + 12, true);
  let cdStart = tdv.getUint32(end + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdStart === 0xffffffff) {
    const loc = end - 20;
    if (loc < 0 || tdv.getUint32(loc, true) !== SIG_LOCATOR64) throw damaged();
    const at = u64(tdv, loc + 8);
    if (at + 56 > tailStart + end) throw damaged();
    const rec = src.read(at, 56);
    const rdv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
    if (rdv.getUint32(0, true) !== SIG_END64) throw damaged();
    count = u64(rdv, 32);
    cdSize = u64(rdv, 40);
    cdStart = u64(rdv, 48);
  }
  if (count > LIMITS.maxEntries || cdSize > LIMITS.maxDirectoryBytes) throw new ToolError('too-complex', file);
  if (cdStart + cdSize > src.size) throw damaged();
  // Only the list of items is read whole; each item's local header and data are read when needed.
  const bytes = src.read(cdStart, cdSize);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const files: Entry[] = [];
  const ranges: [number, number][] = [];
  const folders = new Set<string>();
  const addFolders = (path: string) => {
    const parts = path.split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i++) if (parts[i - 1] !== '') folders.add(parts.slice(0, i).join('/'));
  };
  let total = 0;
  let packedTotal = 0;
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || dv.getUint32(p, true) !== SIG_CENTRAL) throw damaged();
    const madeBy = dv.getUint16(p + 4, true) >>> 8;
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    let packedSize = dv.getUint32(p + 20, true);
    let size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const external = dv.getUint32(p + 38, true);
    let local = dv.getUint32(p + 42, true);
    const nameStart = p + 46;
    const extraEnd = nameStart + nameLen + extraLen;
    if (extraEnd + commentLen > bytes.length) throw damaged();
    const rawName = bytes.subarray(nameStart, nameStart + nameLen);
    let path = decodeName(rawName, (flags & 0x800) !== 0);

    for (let x = nameStart + nameLen; x + 4 <= extraEnd; ) {
      const id = dv.getUint16(x, true);
      const len = dv.getUint16(x + 2, true);
      const body = x + 4;
      if (body + len > extraEnd) throw damaged();
      if (id === 0x0001) {
        // ZIP64 sizes, present only for the fields set to 0xffffffff, in this order.
        let q = body;
        const next = () => {
          if (q + 8 > body + len) throw damaged();
          const v = u64(dv, q);
          q += 8;
          return v;
        };
        if (size === 0xffffffff) size = next();
        if (packedSize === 0xffffffff) packedSize = next();
        if (local === 0xffffffff) local = next();
      } else if (id === 0x7075 && len >= 5 && dv.getUint8(body) === 1 && dv.getUint32(body + 1, true) === crc32(rawName)) {
        // Unicode name written by 7-Zip and Info-ZIP next to an old-style name, kept only while it matches that name.
        try {
          path = utf8.decode(bytes.subarray(body + 5, body + len));
        } catch {
          // Not valid UTF-8: keep the old-style name.
        }
      }
      x = body + len;
    }
    p = extraEnd + commentLen;

    path = safeText(path).replace(/\\/g, '/');
    // Hidden files the Mac's own ZIP tool adds, which nobody packed on purpose.
    if (path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) continue;
    if (path.endsWith('/') || ((external & 0x10) !== 0 && size === 0)) {
      addFolders(path.endsWith('/') ? path : `${path}/`);
      continue;
    }
    const name = path.split('/').pop() ?? '';
    if (name === '.DS_Store' || name === '') continue;
    addFolders(path);
    if (flags & 0x1) throw new ToolError('locked', file);

    // Where the data really starts: after the local header, whose name and extra field can differ from the central copy.
    if (local + 30 > src.size) throw damaged();
    const head = src.read(local, 30);
    const hdv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    if (hdv.getUint32(0, true) !== SIG_LOCAL) throw damaged();
    const dataStart = local + 30 + hdv.getUint16(26, true) + hdv.getUint16(28, true);
    if (dataStart + packedSize > src.size) throw damaged();
    // Overlapping items are how the worst ZIP bombs pack billions of bytes into a few kilobytes.
    ranges.push([local, dataStart + packedSize]);

    const entry: Entry = { path, name: shortName(name), method, crc, packedSize, size, dataStart };
    if (madeBy === 3 && ((external >>> 16) & 0xf000) === 0xa000) entry.leftOut = 'link';
    else if (method !== 0 && method !== 8) entry.leftOut = 'method';
    else {
      if (method === 0 && packedSize !== size) throw damaged();
      if (size >= LIMITS.ratioFloor && size > packedSize * LIMITS.maxRatio) throw new ToolError('zip-bomb', file);
      total += size;
      packedTotal += packedSize;
      if (total > LIMITS.maxTotalBytes) throw new ToolError('zip-bomb', file);
    }
    files.push(entry);
  }

  // Many small files that each grow hundreds of times over add up to the same thing as one big one.
  if (total >= LIMITS.ratioFloor && total > packedTotal * LIMITS.maxRatio) throw new ToolError('zip-bomb', file);
  ranges.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ranges.length; i++) {
    if ((ranges[i] as [number, number])[0] < (ranges[i - 1] as [number, number])[1]) throw new ToolError('zip-bomb', file);
  }
  return { files, folders: folders.size };
}

/**
 * Unpacks one file, handing its bytes to `sink` piece by piece, so no copy of the whole file is ever needed.
 * Its stated size is a hard limit: a file that unpacks to more, or less, or fails its CRC check, is damaged.
 * The checksum is worked out as the pieces go by; `sink` must copy what it keeps, before the end is checked.
 */
export function unpackTo(input: Uint8Array | ZipSource, e: Entry, file: number, sink: (piece: Uint8Array) => void, onBytes?: (packedDone: number) => void): void {
  const damaged = () => new ToolError('damaged', file);
  const src = asSource(input);
  const total = e.packedSize;
  let crc = 0;
  let written = 0;
  const take = (piece: Uint8Array) => {
    if (written + piece.length > e.size) throw damaged();
    crc = crc32(piece, crc);
    written += piece.length;
    sink(piece);
  };
  /** Each CHUNK of the packed data in order, read from the source a READ block at a time. */
  const eachChunk = (use: (chunk: Uint8Array, last: boolean) => void) => {
    for (let block = 0; block < total; block += READ) {
      const data = src.read(e.dataStart + block, Math.min(READ, total - block));
      for (let at = 0; at < data.length; at += CHUNK) {
        const done = block + Math.min(data.length, at + CHUNK);
        use(data.subarray(at, at + CHUNK), done >= total);
        onBytes?.(done);
      }
    }
  };
  if (e.method === 0) {
    eachChunk((chunk) => take(chunk));
  } else {
    let finished = false;
    const inflater = new Inflate((chunk, final) => {
      take(chunk);
      if (final) finished = true;
    });
    try {
      if (total === 0) inflater.push(new Uint8Array(0), true);
      eachChunk((chunk, last) => inflater.push(chunk, last));
    } catch (err) {
      if (err instanceof ToolError) throw err;
      throw damaged();
    }
    if (!finished) throw damaged();
  }
  if (written !== e.size || crc >>> 0 !== e.crc >>> 0) throw damaged();
}

/** Unpacks one file into one array (for small files and tests). Same checks as `unpackTo`. */
export function unpack(bytes: Uint8Array | ZipSource, e: Entry, file: number, onBytes?: (packedDone: number) => void): Uint8Array {
  const out = new Uint8Array(e.size);
  let at = 0;
  unpackTo(bytes, e, file, (piece) => {
    out.set(piece, at);
    at += piece.length;
  }, onBytes);
  return out;
}

/** Bytes gathered before they are handed to the browser as one Blob piece, which it can keep outside the worker's memory. */
const PIECE = 8 * 1024 * 1024;

/**
 * Unpacks one file straight into a Blob, 8 MB at a time, so a 600 MB file never sits whole in the worker's memory.
 * Also gives back the file's first bytes, to tell what kind of file it is.
 */
export function unpackBlob(bytes: Uint8Array | ZipSource, e: Entry, file: number, type: (head: Uint8Array) => string, onBytes?: (packedDone: number) => void): Blob {
  const pieces: Blob[] = [];
  let buf = new Uint8Array(Math.min(PIECE, e.size));
  let fill = 0;
  let kept = 0;
  let head: Uint8Array | undefined;
  unpackTo(bytes, e, file, (piece) => {
    let from = 0;
    while (from < piece.length) {
      const n = Math.min(buf.length - fill, piece.length - from);
      buf.set(piece.subarray(from, from + n), fill);
      fill += n;
      from += n;
      if (fill === buf.length) {
        head ??= buf.slice(0, 4096);
        pieces.push(new Blob([buf]));
        kept += buf.length;
        buf = new Uint8Array(Math.min(PIECE, e.size - kept));
        fill = 0;
      }
    }
  }, onBytes);
  if (fill > 0) {
    head ??= buf.slice(0, 4096);
    pieces.push(new Blob([buf.subarray(0, fill)]));
  }
  return new Blob(pieces, { type: type(head ?? new Uint8Array(0)) });
}

/** The chosen file, read piece by piece with FileReaderSync (workers only), so the ZIP never sits whole in memory. */
export function blobSource(blob: Blob, file: number): ZipSource {
  const Reader = (globalThis as unknown as { FileReaderSync?: new () => { readAsArrayBuffer(b: Blob): ArrayBuffer } }).FileReaderSync;
  if (!Reader) throw new ToolError('failed', file);
  const reader = new Reader();
  return {
    size: blob.size,
    read(at, len) {
      let out: Uint8Array;
      try {
        out = new Uint8Array(reader.readAsArrayBuffer(blob.slice(at, at + len)));
      } catch {
        // The file changed or went away on the disk after it was chosen.
        throw new ToolError('damaged', file);
      }
      if (out.length !== len) throw new ToolError('damaged', file);
      return out;
    },
  };
}
