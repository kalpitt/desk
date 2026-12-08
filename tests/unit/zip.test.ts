import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { entryName, uniqueNames, zipFiles } from '../../src/shell/zip.ts';

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe('ZIP of results', () => {
  it('keeps every file, byte for byte, with Hindi and ₹ names', () => {
    const out = unzipSync(
      zipFiles([
        { name: 'वेतन ₹.jpg', type: 'image/jpeg', bytes: bytes('one') },
        { name: 'b.png', type: 'image/png', bytes: bytes('two') },
      ]),
    );
    expect(Object.keys(out)).toEqual(['वेतन ₹.jpg', 'b.png']);
    expect(new TextDecoder().decode(out['वेतन ₹.jpg'])).toBe('one');
    expect(new TextDecoder().decode(out['b.png'])).toBe('two');
  });

  it('numbers repeated names instead of overwriting, ignoring case', () => {
    expect(uniqueNames(['a.jpg', 'A.jpg', 'a.jpg', 'a (2).jpg', 'noext', 'noext'])).toEqual([
      'a.jpg',
      'A (2).jpg',
      'a (3).jpg',
      'a (2) (2).jpg',
      'noext',
      'noext (2)',
    ]);
  });

  it('never makes folders or paths that climb out of the ZIP', () => {
    expect(entryName('../../etc/passwd')).toBe('passwd');
    expect(entryName('C:\\Users\\x\\photo.jpg')).toBe('photo.jpg');
    expect(entryName('..')).toBe('file');
    expect(entryName('.hidden')).toBe('hidden');
    expect(entryName('a\u0000b\u001f.jpg')).toBe('ab.jpg');
    expect(entryName('')).toBe('file');
  });
});
