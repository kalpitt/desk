import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import type { FileInput, TextInput } from '../../src/shell/types.ts';
import { validateFiles, validateText, type FileLike } from '../../src/shell/validate.ts';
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

  it('passes good files', async () => {
    expect(await code(validateFiles(pdfOnly, [file('a.pdf', pdf), file('b.pdf', pdf)]))).toBe('ok');
  });

  it('takes any file and empty files only when a tool says so, and still applies the limits', async () => {
    const any: FileInput = { ...pdfOnly, accepts: ['any'], allowEmpty: true };
    const odd = new Uint8Array([1, 2, 3]);
    expect(await code(validateFiles(any, [file('a.bin', odd), file('empty.txt', new Uint8Array(0))]))).toBe('ok');
    expect(await code(validateFiles(pdfOnly, [file('empty.pdf', new Uint8Array(0))]))).toBe('empty-file@0');
    expect(await code(validateFiles(pdfOnly, [file('a.bin', odd)]))).toBe('wrong-type@0');
    expect(await code(validateFiles(any, [file('big.bin', new Uint8Array(5001))]))).toBe('too-big@0');
    expect(await code(validateFiles(any, [file('a', odd), file('b', odd), file('c', odd)]))).toBe('too-many');
  });

  it('asks for more files when a tool needs several', async () => {
    const two: FileInput = { ...pdfOnly, minFiles: 2 };
    expect(await code(validateFiles(two, [file('a.pdf', pdf)]))).toBe('too-few');
    expect(await code(validateFiles(two, []))).toBe('no-input');
    expect(await code(validateFiles(two, [file('a.pdf', pdf), file('b.pdf', pdf)]))).toBe('ok');
  });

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

describe('validateText', () => {
  const input: TextInput = { kind: 'text', label: 'Text', maxChars: 10 };
  it('rejects empty, whitespace-only and too-long text', () => {
    expect(() => validateText(input, '')).toThrow('empty-text');
    expect(() => validateText(input, '  \n\t')).toThrow('empty-text');
    expect(() => validateText(input, 'x'.repeat(11))).toThrow('too-long');
    expect(() => validateText(input, '₹ श्री')).not.toThrow();
  });
});
