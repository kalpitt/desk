// Builds a ZIP from chosen files without holding them, or the ZIP, in memory at once.
// Each file is read in pieces from its Blob, packed, and the output is gathered into Blobs, which the browser can
// keep on disk. Peak memory stays near one piece plus PIECE_FLUSH, whatever the total size.
import { Deflate, deflateSync } from 'fflate';
import { ToolError } from '../../shell/errors.ts';
import type { LazyFile } from '../../shell/types.ts';
import { crc32 } from '../../shell/crc32.ts';
import { safeText } from '../extract-zip/unzip.ts';

export const LIMITS = {
  /** Below 65,535 entries and 4 GiB, so the plain ZIP format is enough (no ZIP64), which every unzip tool reads. */
  maxFiles: 10_000,
  maxTotalBytes: 2_000_000_000,
};

/** Bytes read from a file at a time. */
const READ_CHUNK = 4 * 1024 * 1024;
/** Output gathered in memory before it is handed to the browser as a Blob. */
const PIECE_FLUSH = 16 * 1024 * 1024;
/** How much of a file is test-packed to decide whether packing it is worth it. */
const SAMPLE = 256 * 1024;
/** Pack a file only if the test piece shrinks below this share of its size. Photos, videos and ZIPs do not. */
const WORTH_IT = 0.97;

export type Mode = 'normal' | 'store';

/** Gathers output bytes into Blobs, a few megabytes at a time. */
class Sink {
  private parts: BlobPart[] = [];
  private pending: Uint8Array[] = [];
  private pendingBytes = 0;
  size = 0;

  push(b: Uint8Array | Blob): void {
    if (b instanceof Blob) {
      this.flush();
      this.parts.push(b);
      this.size += b.size;
      return;
    }
    this.pending.push(b);
    this.pendingBytes += b.length;
    this.size += b.length;
    if (this.pendingBytes >= PIECE_FLUSH) this.flush();
  }

  private flush(): void {
    if (this.pending.length === 0) return;
    this.parts.push(new Blob(this.pending as Uint8Array<ArrayBuffer>[]));
    this.pending = [];
    this.pendingBytes = 0;
  }

  blob(type?: string): Blob {
    this.flush();
    return new Blob(this.parts, type ? { type } : {});
  }
}

/**
 * A safe path inside the ZIP: forward slashes, no empty, "." or ".." parts (so nothing can unpack outside its folder),
 * no control characters or direction marks. Never empty.
 */
export function cleanPath(path: string): string {
  const parts = path
    .split(/[/\\]/)
    .map((p) => safeText(p).trim())
    .filter((p) => p !== '' && p !== '.' && p !== '..');
  // A Windows drive letter such as "C:" at the start would make some tools unpack to that drive.
  if (parts.length > 0 && /^[a-z]:$/i.test(parts[0] as string)) parts.shift();
  return parts.join('/') || 'file';
}

/** Gives repeated paths a number, the way a computer does: a/notes.txt, a/notes (2).txt. Case is ignored, as on Windows and Mac. */
export function uniquePaths(paths: readonly string[]): string[] {
  const used = new Set<string>();
  return paths.map((raw) => {
    const path = cleanPath(raw);
    if (!used.has(path.toLowerCase())) {
      used.add(path.toLowerCase());
      return path;
    }
    const slash = path.lastIndexOf('/');
    const dir = path.slice(0, slash + 1);
    const name = path.slice(slash + 1);
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    for (let n = 2; ; n++) {
      const candidate = `${dir}${stem} (${n})${ext}`;
      if (!used.has(candidate.toLowerCase())) {
        used.add(candidate.toLowerCase());
        return candidate;
      }
    }
  });
}

/** The folder every path sits in, such as "photos" for photos/a.jpg and photos/2024/b.jpg, or null when there is none. */
export function commonFolder(paths: readonly string[]): string | null {
  let top: string | null = null;
  for (const p of paths) {
    const slash = p.indexOf('/');
    if (slash <= 0) return null;
    const first = p.slice(0, slash);
    if (top === null) top = first;
    else if (top !== first) return null;
  }
  return top;
}

/** Date and time in the old DOS form ZIP uses: local time, 2-second steps, 1980 to 2107. */
export function dosDateTime(ms: number): { time: number; date: number } {
  const d = new Date(Number.isFinite(ms) ? ms : 0);
  const year = d.getFullYear();
  if (year < 1980) return { time: 0, date: (1 << 5) | 1 };
  if (year > 2107) return { time: (23 << 11) | (59 << 5) | 29, date: (127 << 9) | (12 << 5) | 31 };
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

interface Packed {
  data: Blob;
  method: 0 | 8;
  crc: number;
  packedSize: number;
}

async function read(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

/**
 * Store a file as it is. The bytes read are copied into the ZIP, not linked to the chosen file: a link to a file on
 * disk can come back empty once the worker ends, or change if the file is edited before the download.
 */
async function store(f: LazyFile, onBytes: (n: number) => void): Promise<Packed> {
  const out = new Sink();
  let crc = 0;
  for (let at = 0; at < f.size; at += READ_CHUNK) {
    const chunk = await read(f.blob, at, Math.min(f.size, at + READ_CHUNK));
    crc = crc32(chunk, crc);
    out.push(chunk);
    onBytes(at + chunk.length);
  }
  if (out.size !== f.size) throw new ToolError('failed');
  return { data: out.blob(), method: 0, crc, packedSize: f.size };
}

/** Pack a file with Deflate, reading and packing it piece by piece. */
async function deflate(f: LazyFile, onBytes: (n: number) => void): Promise<Packed> {
  const out = new Sink();
  const z = new Deflate({ level: 6 }, (chunk) => out.push(chunk));
  let crc = 0;
  let got = 0;
  for (let at = 0; at < f.size; at += READ_CHUNK) {
    const chunk = await read(f.blob, at, Math.min(f.size, at + READ_CHUNK));
    crc = crc32(chunk, crc);
    // A file that got shorter on disk while it was read would leave the packed data unfinished: stop instead.
    if (chunk.length === 0) throw new ToolError('failed');
    got += chunk.length;
    z.push(chunk, at + chunk.length >= f.size);
    onBytes(at + chunk.length);
  }
  if (got !== f.size) throw new ToolError('failed');
  return { data: out.blob(), method: 8, crc, packedSize: out.size };
}

/** Whether packing this file is worth the time: test-pack its first piece quickly. */
async function worthPacking(f: LazyFile): Promise<boolean> {
  if (f.size === 0) return false;
  const sample = await read(f.blob, 0, Math.min(f.size, SAMPLE));
  return deflateSync(sample, { level: 1 }).length < sample.length * WORTH_IT;
}

function u16(v: number): number[] {
  return [v & 0xff, (v >>> 8) & 0xff];
}
function u32(v: number): number[] {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

export interface BuildResult {
  zip: Blob;
  packed: number;
  stored: number;
}

/**
 * Build the ZIP. `onProgress` gets the share of input bytes done (0 to 1) and the index of the file being read.
 * Throws ToolError 'too-big-total' if the ZIP would pass 4 GiB, which the plain ZIP format cannot hold.
 */
export async function buildZip(files: readonly LazyFile[], mode: Mode, onProgress: (share: number, file: number) => void): Promise<BuildResult> {
  if (files.length === 0) throw new ToolError('no-input');
  if (files.length > LIMITS.maxFiles) throw new ToolError('too-many');
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > LIMITS.maxTotalBytes) throw new ToolError('too-big-total');
  const paths = uniquePaths(files.map((f) => f.path));
  const enc = new TextEncoder();
  const sink = new Sink();
  const central: number[][] = [];
  let done = 0;
  let packed = 0;
  let stored = 0;

  for (const [i, f] of files.entries()) {
    const name = enc.encode(paths[i]);
    const report = (n: number) => onProgress(total === 0 ? 1 : (done + n) / total, i);
    report(0);
    let p: Packed;
    if (mode === 'normal' && (await worthPacking(f))) {
      p = await deflate(f, report);
      // The test piece can mislead (a text header before a photo, say). A file that did not shrink is stored instead.
      if (p.packedSize >= f.size) p = await store(f, report);
    } else p = await store(f, report);
    if (p.method === 8) packed++;
    else stored++;
    done += f.size;

    const offset = sink.size;
    const { time, date } = dosDateTime(f.modified);
    // Bit 11: the name is UTF-8, so Hindi and other names unpack correctly everywhere.
    const flags = 0x0800;
    const version = p.method === 8 ? 20 : 10;
    const shared = [...u16(version), ...u16(flags), ...u16(p.method), ...u16(time), ...u16(date), ...u32(p.crc), ...u32(p.packedSize), ...u32(f.size), ...u16(name.length), ...u16(0)];
    sink.push(Uint8Array.from([...u32(0x04034b50), ...shared]));
    sink.push(name);
    sink.push(p.data);
    // Made by: version 2.0. External attributes 0: a plain file.
    central.push([...u32(0x02014b50), ...u16(20), ...shared, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]);
    central.push(Array.from(name));
    if (sink.size > 0xffff_ffff) throw new ToolError('too-big-total');
  }

  const cdOffset = sink.size;
  let cdSize = 0;
  for (const part of central) {
    sink.push(Uint8Array.from(part));
    cdSize += part.length;
  }
  if (sink.size > 0xffff_ffff) throw new ToolError('too-big-total');
  sink.push(Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(cdOffset), ...u16(0)]));
  onProgress(1, files.length - 1);
  return { zip: sink.blob('application/zip'), packed, stored };
}
