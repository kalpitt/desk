import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { zipFiles } from '../../src/shell/zip.ts';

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
});
