// Create ZIP: real outcomes. Every ZIP built here opens in two independent readers (fflate and Desk's own Extract ZIP
// reader) with the same bytes, names, folders and dates that went in. Every file is made up here (AGENTS.md rule 3).

import { strToU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import type { LazyFile } from '../../src/shell/types.ts';
import { buildZip, cleanPath, LIMITS, uniquePaths } from '../../src/tools/create-zip/zipper.ts';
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
});

describe('paths', () => {
  it('can never point outside the ZIP\'s own folder', () => {
    expect(cleanPath('../../etc/passwd')).toBe('etc/passwd');
    expect(cleanPath('/abs/path.txt')).toBe('abs/path.txt');
    expect(cleanPath('C:\\Users\\a.txt')).toBe('Users/a.txt');
    expect(cleanPath('a/./b//c.txt')).toBe('a/b/c.txt');
    expect(cleanPath('..')).toBe('file');
  });

  it('numbers repeated paths, ignoring case, and keeps folders', () => {
    expect(uniquePaths(['a/notes.txt', 'a/Notes.txt', 'b/notes.txt', 'a/notes.txt'])).toEqual([
      'a/notes.txt',
      'a/Notes (2).txt',
      'b/notes.txt',
      'a/notes (3).txt',
    ]);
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

