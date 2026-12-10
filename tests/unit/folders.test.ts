// Dropped folders (src/shell/folders.ts): every file is found with its path, folders are read past the browser's
// batches of 100, and a huge drop stops at the limit. The entries are made up to behave like the browser's.
import { describe, expect, it } from 'vitest';
import { walkEntries } from '../../src/shell/folders.ts';

type Fake = { isFile: boolean; isDirectory: boolean; name: string; file?: unknown; createReader?: unknown };

function file(name: string): Fake {
  return { isFile: true, isDirectory: false, name, file: (ok: (f: File) => void) => ok(new File([name], name)) };
}

function dir(name: string, children: Fake[]): Fake {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let at = 0;
      // Like Chrome: at most 100 entries a call, then an empty batch.
      return { readEntries: (ok: (l: Fake[]) => void) => ok(children.slice(at, (at += 100))) };
    },
  };
}

describe('walkEntries', () => {
  it('finds every file with its path inside the dropped folder', async () => {
    const found = await walkEntries([dir('Tax papers', [file('notes.txt'), dir('बिल', [file('bill.txt')])]), file('loose.txt')], 100);
    expect(found.map((d) => d.path)).toEqual(['Tax papers/notes.txt', 'Tax papers/बिल/bill.txt', 'loose.txt']);
    expect(await found[1]!.file.text()).toBe('bill.txt');
  });

  it('reads folders bigger than one batch', async () => {
    const many = Array.from({ length: 250 }, (_, i) => file(`f${i}.txt`));
    expect(await walkEntries([dir('big', many)], 1000)).toHaveLength(250);
  });

  it('stops soon after the limit, so a drop of a whole disk cannot hang the tab', async () => {
    const many = Array.from({ length: 250 }, (_, i) => file(`f${i}.txt`));
    const found = await walkEntries([dir('big', many)], 10);
    expect(found.length).toBeGreaterThan(10);
    expect(found.length).toBeLessThanOrEqual(11);
  });
});
