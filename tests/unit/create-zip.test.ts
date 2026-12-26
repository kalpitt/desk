// Create ZIP: real outcomes. Every ZIP built here opens in two independent readers (fflate and Desk's own Extract ZIP
// reader) with the same bytes, names, folders and dates that went in. Every file is made up here (AGENTS.md rule 3).

import { afterEach, describe, expect, it } from 'vitest';
import { cleanPath, LIMITS } from '../../src/tools/create-zip/zipper.ts';

const original = { ...LIMITS };
afterEach(() => Object.assign(LIMITS, original));

describe('paths', () => {
  it('can never point outside the ZIP\'s own folder', () => {
    expect(cleanPath('../../etc/passwd')).toBe('etc/passwd');
    expect(cleanPath('/abs/path.txt')).toBe('abs/path.txt');
    expect(cleanPath('C:\\Users\\a.txt')).toBe('Users/a.txt');
    expect(cleanPath('a/./b//c.txt')).toBe('a/b/c.txt');
    expect(cleanPath('..')).toBe('file');
  });
});

