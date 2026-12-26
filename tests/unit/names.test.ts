import { describe, expect, it } from 'vitest';
import { fileName, stemOf } from '../../src/shell/names.ts';

describe('Download names', () => {
  it('never gives an empty, hidden or folder name', () => {
    expect(stemOf('.png')).toBe('png');
    expect(stemOf('...')).toBe('file');
    expect(stemOf('')).toBe('file');
    expect(stemOf('../../etc/passwd')).toBe('passwd');
    expect(stemOf('a\\b\\c.pdf')).toBe('c');
    expect(stemOf('bad\u0000\u001fname.pdf')).toBe('badname');
    expect(fileName('', 'MERGED', 'pdf')).toBe('file-merged-by-desk.pdf');
  });
});
