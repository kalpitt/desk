import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { entryName, uniqueNames, zipFiles } from '../../src/shell/zip.ts';

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe('ZIP of results', () => {
  it('keeps every file, byte for byte, with Hindi and ₹ names', async () => {
    const zip = await zipFiles([
      { name: 'वेतन ₹.jpg', bytes: bytes('one') },
      { name: 'b.png', bytes: bytes('two') },
    ]);
    expect(zip.type).toBe('application/zip');
    const out = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(out)).toEqual(['वेतन ₹.jpg', 'b.png']);
    expect(new TextDecoder().decode(out['वेतन ₹.jpg'])).toBe('one');
    expect(new TextDecoder().decode(out['b.png'])).toBe('two');
  });

  it('checks big files piece by piece, with the same result as one pass, and an empty file is fine', async () => {
    // 9 MB crosses two 4 MB checksum pieces, so the running value between pieces is tested.
    const big = new Uint8Array(9 * 1024 * 1024);
    for (let i = 0; i < big.length; i++) big[i] = (i * 7919 + 13) % 251;
    const zip = await zipFiles([
      { name: 'big.bin', bytes: big.buffer },
      { name: 'empty.txt', bytes: new ArrayBuffer(0) },
    ]);
    const out = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Buffer.compare(out['big.bin']!, big)).toBe(0);
    expect(out['empty.txt']!.length).toBe(0);
    // Stored, not packed again: only headers are added (30 + 46 bytes per file plus its name, twice, and 22 at the end).
    expect(zip.size).toBe(big.length + (30 + 46) * 2 + ('big.bin'.length + 'empty.txt'.length) * 2 + 22);
  });

  it('takes results that came back as Blobs (Extract ZIP) as well as plain bytes', async () => {
    const zip = await zipFiles([
      { name: 'a.txt', bytes: new ArrayBuffer(0), blob: new Blob(['from a blob ₹']) },
      { name: 'b.txt', bytes: bytes('plain') },
    ]);
    const out = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(new TextDecoder().decode(out['a.txt'])).toBe('from a blob ₹');
    expect(new TextDecoder().decode(out['b.txt'])).toBe('plain');
  });

  it('reads a Blob bigger than one checksum slice (4 MB) in slices, never whole, and still gets the checksum right', async () => {
    const big = new Uint8Array(9 * 1024 * 1024 + 7);
    for (let i = 0; i < big.length; i++) big[i] = (i * 13) % 253;
    const blob = new Blob([big]);
    const reads: number[] = [];
    const whole = blob.arrayBuffer.bind(blob);
    blob.arrayBuffer = () => {
      reads.push(blob.size);
      return whole();
    };
    const sliceOf = blob.slice.bind(blob);
    blob.slice = (start?: number, end?: number) => {
      const part = sliceOf(start, end);
      reads.push(part.size);
      return part;
    };
    const zip = await zipFiles([{ name: 'big.bin', bytes: new ArrayBuffer(0), blob }]);
    expect(Math.max(...reads)).toBeLessThanOrEqual(4 * 1024 * 1024);
    const out = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Buffer.compare(out['big.bin']!, big)).toBe(0);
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
