// Create ZIP: real outcomes. Every ZIP built here opens in two independent readers (fflate and Desk's own Extract ZIP
// reader) with the same bytes, names, folders and dates that went in. Every file is made up here (AGENTS.md rule 3).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { topFolder } from '../../src/shell/names.ts';
import type { LazyFile } from '../../src/shell/types.ts';
import { buildZip, cleanPath, commonFolder, dosDateTime, LIMITS, uniquePaths } from '../../src/tools/create-zip/zipper.ts';
import { listZip, unpack } from '../../src/tools/extract-zip/unzip.ts';
import { makePng } from '../fixtures/hostile.ts';

const original = { ...LIMITS };
afterEach(() => Object.assign(LIMITS, original));

const MAY_2024 = new Date(2024, 4, 17, 14, 30, 10).getTime();

function lazy(path: string, bytes: Uint8Array, modified = MAY_2024): LazyFile {
  return { path, size: bytes.length, modified, blob: new Blob([bytes as Uint8Array<ArrayBuffer>]) };
}

async function zipOf(files: LazyFile[], mode: 'normal' | 'store' = 'normal') {
  const r = await buildZip(files, mode, () => {});
  return { ...r, bytes: new Uint8Array(await r.zip.arrayBuffer()) };
}

/** Pseudo-random bytes that do not shrink, like a photo. Same seed, same bytes. */
function noise(n: number, seed = 7): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    // xorshift32
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    out[i] = x & 0xff;
  }
  return out;
}

/** A file that is shorter on disk than when it was chosen (edited or cut while Desk reads it). */
function shrunk(path: string, bytes: Uint8Array, claimed: number): LazyFile {
  return { ...lazy(path, bytes), size: claimed };
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ToolError) return e.code;
    throw e;
  }
  return 'no error';
}

const text = 'वेतन पर्ची ₹1,00,000.50\n'.repeat(2000);

describe('buildZip', () => {
  it('makes a ZIP that two readers open with the same names, folders and bytes', async () => {
    const png = Uint8Array.from(makePng(40, 30, 3));
    const files = [
      lazy('photos/वेतन/पर्ची ₹.txt', strToU8(text)),
      lazy('photos/dot.png', png),
      lazy('photos/empty.txt', new Uint8Array(0)),
    ];
    const { bytes, packed, stored } = await zipOf(files);
    const viaFflate = unzipSync(bytes);
    expect(Object.keys(viaFflate)).toEqual(['photos/वेतन/पर्ची ₹.txt', 'photos/dot.png', 'photos/empty.txt']);
    expect(new TextDecoder().decode(viaFflate['photos/वेतन/पर्ची ₹.txt'])).toBe(text);
    expect(viaFflate['photos/dot.png']).toEqual(png);
    expect(viaFflate['photos/empty.txt']!.length).toBe(0);

    const listing = listZip(bytes, 0);
    expect(listing.files.map((e) => e.path)).toEqual(['photos/वेतन/पर्ची ₹.txt', 'photos/dot.png', 'photos/empty.txt']);
    for (const [i, e] of listing.files.entries()) {
      expect(unpack(bytes, e, 0)).toEqual(new Uint8Array(await files[i]!.blob.arrayBuffer()));
    }
    // The made-up PNG is mostly zeros, so it shrinks too; the empty file is stored.
    expect(packed).toBe(2);
    expect(stored).toBe(1);
  });

  it('packs text much smaller and stores files that do not shrink as they are', async () => {
    const photo = noise(300_000);
    const { bytes, zip } = await zipOf([lazy('notes.txt', strToU8(text)), lazy('photo.jpg', photo)]);
    const entries = listZip(bytes, 0).files;
    expect(entries[0]!.packedSize).toBeLessThan(entries[0]!.size / 10);
    // Stored: the photo's bytes sit in the ZIP unchanged.
    expect(entries[1]!.packedSize).toBe(photo.length);
    expect(zip.size).toBeLessThan(text.length / 10 + photo.length + 1000);
  });

  it('gets back a file whose start shrinks but whose body does not, byte for byte', async () => {
    const start = strToU8('a'.repeat(300_000));
    const body = noise(2_000_000);
    const mixed = new Uint8Array(start.length + body.length);
    mixed.set(start);
    mixed.set(body, start.length);
    const { bytes } = await zipOf([lazy('mixed.bin', mixed)]);
    const [e] = listZip(bytes, 0).files;
    expect(e!.packedSize).toBeLessThan(mixed.length);
    expect(unpack(bytes, e!, 0)).toEqual(mixed);
  });

  it('stores everything in fast mode', async () => {
    const { bytes, packed, stored } = await zipOf([lazy('notes.txt', strToU8(text))], 'store');
    expect(listZip(bytes, 0).files[0]!.packedSize).toBe(strToU8(text).length);
    expect(packed).toBe(0);
    expect(stored).toBe(1);
  });

  it('reads files larger than one piece (4 MB) and gets the checksum right across pieces', async () => {
    const big = new Uint8Array(9 * 1024 * 1024 + 123);
    for (let i = 0; i < big.length; i++) big[i] = (i * 31) % 251;
    const { bytes } = await zipOf([lazy('big.bin', big)]);
    // Extract ZIP's reader checks the CRC and throws 'damaged' if it is wrong.
    expect(unpack(bytes, listZip(bytes, 0).files[0]!, 0)).toEqual(big);
    const stored = await zipOf([lazy('big.bin', big)], 'store');
    expect(unpack(stored.bytes, listZip(stored.bytes, 0).files[0]!, 0)).toEqual(big);
  }, 60_000);

  it('keeps the last change date of each file', async () => {
    const { bytes } = await zipOf([lazy('a.txt', strToU8('hello'))]);
    const dv = new DataView(bytes.buffer);
    const { time, date } = dosDateTime(MAY_2024);
    expect(dv.getUint16(10, true)).toBe(time);
    expect(dv.getUint16(12, true)).toBe(date);
  });

  it('marks names as UTF-8', async () => {
    const { bytes } = await zipOf([lazy('पर्ची.txt', strToU8('x'))]);
    expect(new DataView(bytes.buffer).getUint16(6, true) & 0x0800).toBe(0x0800);
  });

  it('opens in Python\'s zipfile, a third reader, with every checksum right', async () => {
    const { bytes } = await zipOf([lazy('docs/वेतन.txt', strToU8(text)), lazy('docs/photo.jpg', noise(50_000))]);
    const dir = mkdtempSync(join(tmpdir(), 'desk-zip-'));
    const path = join(dir, 'test.zip');
    writeFileSync(path, bytes);
    const script = 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nprint(z.testzip())\nprint("|".join(z.namelist()))';
    const out = execFileSync('python3', ['-I', '-c', script, path], { encoding: 'utf8' }).trim().split('\n');
    expect(out).toEqual(['None', 'docs/वेतन.txt|docs/photo.jpg']);
  });

  it('refuses more files or bytes than the limits before reading anything', async () => {
    LIMITS.maxFiles = 2;
    expect(await errorOf(buildZip([lazy('a', strToU8('a')), lazy('b', strToU8('b')), lazy('c', strToU8('c'))], 'normal', () => {}))).toBe('too-many');
    LIMITS.maxTotalBytes = 3;
    expect(await errorOf(buildZip([lazy('a', strToU8('abcd'))], 'normal', () => {}))).toBe('too-big-total');
    expect(await errorOf(buildZip([], 'normal', () => {}))).toBe('no-input');
  });

  it('reports progress from 0 to 1 with the file being read', async () => {
    const seen: [number, number][] = [];
    await buildZip([lazy('a.txt', strToU8(text)), lazy('b.txt', strToU8(text))], 'normal', (s, f) => seen.push([s, f]));
    expect(seen[0]).toEqual([0, 0]);
    expect(seen.at(-1)).toEqual([1, 1]);
    expect(seen.some(([, f]) => f === 1)).toBe(true);
    for (let i = 1; i < seen.length; i++) expect(seen[i]![0]).toBeGreaterThanOrEqual(seen[i - 1]![0]);
  });
});

describe('paths', () => {
  it('can never point outside the ZIP\'s own folder', () => {
    expect(cleanPath('../../etc/passwd')).toBe('etc/passwd');
    expect(cleanPath('/abs/path.txt')).toBe('abs/path.txt');
    expect(cleanPath('C:\\Users\\a.txt')).toBe('Users/a.txt');
    expect(cleanPath('a/./b//c.txt')).toBe('a/b/c.txt');
    expect(cleanPath('..')).toBe('file');
  });

  it('drops control characters and direction marks that could hide a real extension', () => {
    expect(cleanPath('photo\u202Egpj.exe')).toBe('photogpj.exe');
    expect(cleanPath('a\u0000b.txt')).toBe('ab.txt');
  });

  it('numbers repeated paths, ignoring case, and keeps folders', () => {
    expect(uniquePaths(['a/notes.txt', 'a/Notes.txt', 'b/notes.txt', 'a/notes.txt'])).toEqual([
      'a/notes.txt',
      'a/Notes (2).txt',
      'b/notes.txt',
      'a/notes (3).txt',
    ]);
  });

  it('finds the folder every file came from', () => {
    expect(commonFolder(['photos/a.jpg', 'photos/2024/b.jpg'])).toBe('photos');
    expect(commonFolder(['photos/a.jpg', 'other/b.jpg'])).toBeNull();
    expect(commonFolder(['a.jpg'])).toBeNull();
    expect(topFolder('photos/2024/a.jpg')).toBe('photos');
  });

  it('turns dates before 1980 into 1 January 1980, the earliest a ZIP can hold', () => {
    expect(dosDateTime(new Date(1970, 0, 1).getTime())).toEqual({ time: 0, date: (1 << 5) | 1 });
    expect(dosDateTime(Number.NaN)).toEqual({ time: 0, date: (1 << 5) | 1 });
  });
});

describe('a file that changes while it is read', () => {
  it('stops with an error instead of writing a broken ZIP, packed or stored', async () => {
    const text = strToU8('वेतन पर्ची ₹1,00,000.50\n'.repeat(400_000));
    for (const mode of ['normal', 'store'] as const) {
      expect(await errorOf(zipOf([shrunk('notes.txt', text.subarray(0, 5_000_000), text.length)], mode)), mode).toMatch(/^failed/);
    }
  }, 60_000);
});

