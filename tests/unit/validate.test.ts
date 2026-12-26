import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import type { FileInput } from '../../src/shell/types.ts';
import { validateFiles, type FileLike } from '../../src/shell/validate.ts';
import { makePdf, makePng } from '../fixtures/hostile.ts';

function file(name: string, bytes: Uint8Array): FileLike {
  return {
    name,
    size: bytes.length,
    slice: (a, b) => ({ arrayBuffer: async () => bytes.slice(a, b).buffer as ArrayBuffer }),
  };
}

const pdfOnly: FileInput = { kind: 'files', accepts: ['pdf'], multiple: true, maxFiles: 2, maxFileBytes: 5000, maxTotalBytes: 6000 };

async function code(p: Promise<void>) {
  try {
    await p;
    return 'ok';
  } catch (e) {
    expect(e).toBeInstanceOf(ToolError);
    const err = e as ToolError;
    return err.fileIndex === undefined ? err.code : `${err.code}@${err.fileIndex}`;
  }
}

describe('validateFiles', () => {
  const pdf = makePdf();

  it('names the exact problem and file', async () => {
    expect(await code(validateFiles(pdfOnly, []))).toBe('no-input');
    expect(await code(validateFiles(pdfOnly, [file('a.pdf', pdf), file('b.pdf', pdf), file('c.pdf', pdf)]))).toBe('too-many');
    expect(await code(validateFiles(pdfOnly, [file('a.pdf', pdf), file('empty.pdf', new Uint8Array())]))).toBe('empty-file@1');
    expect(await code(validateFiles(pdfOnly, [file('big.pdf', new Uint8Array(5001))]))).toBe('too-big@0');
    expect(await code(validateFiles(pdfOnly, [file('a.pdf', new Uint8Array(4000)), file('b.pdf', new Uint8Array(4000))]))).toBe('too-big-total');
    expect(await code(validateFiles(pdfOnly, [file('a.pdf', pdf), file('photo.pdf', makePng(2, 2))]))).toBe('wrong-type@1');
  });

  it('checks size before reading content, so a huge file is never read', async () => {
    let read = false;
    const huge: FileLike = {
      name: 'huge.pdf',
      size: 10 ** 12,
      slice: () => ({
        arrayBuffer: async () => {
          read = true;
          return new ArrayBuffer(0);
        },
      }),
    };
    expect(await code(validateFiles(pdfOnly, [huge]))).toBe('too-big@0');
    expect(read).toBe(false);
  });
});
