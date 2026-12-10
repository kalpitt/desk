// Protect PDF: real outcomes. pdf.js (not the library that wrote the file) refuses to open it without the
// password and reads every page with it. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { checkPasswords, protectPdf } from '../../src/tools/protect-pdf/protect.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

async function makeDoc(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 400]).drawText('Salary slip 1', { x: 20, y: 350, size: 14, font });
  doc.addPage([300, 400]).drawText('Salary slip 2', { x: 20, y: 350, size: 14, font });
  return doc.save();
}

async function open(bytes: Uint8Array, password?: string): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0, ...(password === undefined ? {} : { password }) });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      out.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(''));
    }
    return out;
  } finally {
    await task.destroy();
  }
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return e instanceof ToolError ? e.code : String(e);
  }
  return 'no error';
}

describe('passwords', () => {
  it('must be typed twice the same, and not be empty or too long', () => {
    expect(checkPasswords('river horse 42', 'river horse 42')).toBe('river horse 42');
    expect(codeOf(() => checkPasswords('', ''))).toBe('no-input');
    expect(codeOf(() => checkPasswords('abc', 'abd'))).toBe('passwords-differ');
    expect(codeOf(() => checkPasswords('x'.repeat(128), 'x'.repeat(128)))).toBe('too-long');
    expect(checkPasswords('x'.repeat(127), 'x'.repeat(127))).toHaveLength(127);
  });

  it('are prepared the way PDF readers prepare a typed password (NFKC)', () => {
    expect(checkPasswords('ﬁle①', 'ﬁle①')).toBe('file1');
    const nfd = 'क़'.normalize('NFD');
    expect(checkPasswords(nfd, nfd)).toBe(nfd.normalize('NFKC'));
  });
});

describe('protecting', () => {
  it('pdf.js cannot open the file without the password, and reads every page with it', async () => {
    const locked = await protectPdf({ name: 'slip.pdf', bytes: await makeDoc() }, 0, 'river horse 42');
    await expect(open(locked)).rejects.toMatchObject({ name: 'PasswordException' });
    await expect(open(locked, 'wrong')).rejects.toMatchObject({ name: 'PasswordException' });
    expect(await open(locked, 'river horse 42')).toEqual(['Salary slip 1', 'Salary slip 2']);
    // The text is not in the file in the clear.
    expect(Buffer.from(locked).includes('Salary')).toBe(false);
    expect(Buffer.from(locked).toString('latin1')).toMatch(/\/V 5/);
  });

  it('a Hindi password works', async () => {
    const password = checkPasswords('पासवर्ड ₹१२३', 'पासवर्ड ₹१२३');
    const locked = await protectPdf({ name: 'a.pdf', bytes: await makeDoc() }, 0, password);
    expect(await open(locked, 'पासवर्ड ₹१२३')).toEqual(['Salary slip 1', 'Salary slip 2']);
  });

  it('a PDF that already has a password is refused, and broken files are damaged', async () => {
    const err = await protectPdf({ name: 'x.pdf', bytes: makeLockedPdf() }, 0, 'p').catch((e) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect(err.code).toBe('locked');
    const pdfs = hostileFiles().filter((f) => f.name.endsWith('.pdf') && !f.name.includes('locked'));
    expect(pdfs.length).toBeGreaterThan(0);
    for (const f of pdfs) {
      const e = await protectPdf({ name: f.name, bytes: f.bytes }, 0, 'p').then(
        () => null,
        (err: unknown) => err,
      );
      expect(e, f.name).toBeInstanceOf(ToolError);
      expect((e as ToolError).code, f.name).toBe('damaged');
    }
  });
});
