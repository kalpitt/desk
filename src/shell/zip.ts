// "Download all as ZIP" for tools that give back several files. Runs on the page, only when the button is pressed.
// Files are stored, not compressed again: tool outputs (images, PDFs) are already compressed, so storing is fast
// and the ZIP is barely bigger than the files added together. The ZIP is built as a Blob from the files' own bytes,
// with no second copy in the page's memory, and the checksums are worked out in pieces with pauses between them,
// so a 600 MB batch never freezes the page.
import { crc32 } from './crc32.ts';

/** A safe name for a ZIP entry: no folders, no ".." tricks, no control characters, never empty. */
export function entryName(name: string): string {
  const base = name.replace(/[\u0000-\u001f\u007f]/g, '').split(/[/\\]/).pop() ?? '';
  const trimmed = base.replace(/^\.+/, '').trim();
  return trimmed === '' ? 'file' : trimmed;
}

/** Gives repeated names a number, the way a computer does: photo.jpg, photo (2).jpg, photo (3).jpg. */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const name = entryName(raw);
    if (!used.has(name.toLowerCase())) {
      used.add(name.toLowerCase());
      return name;
    }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    for (let n = 2; ; n++) {
      const candidate = `${stem} (${n})${ext}`;
      if (!used.has(candidate.toLowerCase())) {
        used.add(candidate.toLowerCase());
        return candidate;
      }
    }
  });
}

/** Bytes checksummed before giving the page a moment to respond. */
const SLICE = 4 * 1024 * 1024;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function checksum(b: Uint8Array): Promise<number> {
  let crc = 0;
  for (let at = 0; at < b.length; at += SLICE) {
    crc = crc32(b.subarray(at, at + SLICE), crc);
    if (at + SLICE < b.length) await pause();
  }
  return crc;
}

/** The checksum of a Blob, read one slice at a time, so a big file never sits whole in the page's memory. */
async function blobChecksum(blob: Blob): Promise<number> {
  let crc = 0;
  for (let at = 0; at < blob.size; at += SLICE) {
    crc = crc32(new Uint8Array(await blob.slice(at, at + SLICE).arrayBuffer()), crc);
    if (at + SLICE < blob.size) await pause();
  }
  return crc;
}

function le(...fields: [value: number, bytes: 2 | 4][]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0));
  const dv = new DataView(out.buffer);
  let at = 0;
  for (const [v, size] of fields) {
    if (size === 2) dv.setUint16(at, v, true);
    else dv.setUint32(at, v >>> 0, true);
    at += size;
  }
  return out;
}

/**
 * A plain ZIP (stored, UTF-8 names) of the files, as a Blob. Throws RangeError past the 4 GiB a plain ZIP can hold.
 * A file given as a Blob (OutputFile.blob) is read in slices for its checksum and then linked into the ZIP as it is.
 */
export async function zipFiles(files: readonly { name: string; bytes: ArrayBuffer; blob?: Blob | undefined }[]): Promise<Blob> {
  const names = uniqueNames(files.map((f) => f.name));
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let centralSize = 0;
  for (const [i, f] of files.entries()) {
    const name = enc.encode(names[i]);
    const data = f.blob ?? new Uint8Array(f.bytes);
    const size = f.blob ? f.blob.size : f.bytes.byteLength;
    const crc = f.blob ? await blobChecksum(f.blob) : await checksum(data as Uint8Array);
    // Version 1.0, bit 11 (name is UTF-8), method 0 (stored), time and date 0 (1980-01-01).
    const shared: [number, 2 | 4][] = [[10, 2], [0x0800, 2], [0, 2], [0, 2], [(1 << 5) | 1, 2], [crc, 4], [size, 4], [size, 4], [name.length, 2], [0, 2]];
    const local = le([0x04034b50, 4], ...shared);
    const entry = le([0x02014b50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]);
    parts.push(local, name, data as BlobPart);
    central.push(entry, name);
    offset += local.length + name.length + size;
    centralSize += entry.length + name.length;
    if (offset + centralSize + 22 > 0xffff_ffff) throw new RangeError('ZIP too big');
  }
  const end = le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [centralSize, 4], [offset, 4], [0, 2]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
