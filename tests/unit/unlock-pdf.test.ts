// Unlock PDF: real outcomes. Files locked here with each cipher readers meet (AES-256, AES-128, RC4) come back
// opening in pdf.js without a password, with their text. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, StandardFonts, type EncryptionAlgorithm } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { checkPasswords, protectPdf } from '../../src/tools/protect-pdf/protect.ts';
import { candidates, unlockPdf } from '../../src/tools/unlock-pdf/unlock.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

async function makeDoc(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([300, 400]).drawText('Made-up payslip', { x: 20, y: 350, size: 14, font });
  doc.addPage([300, 400]).drawText('Page two', { x: 20, y: 350, size: 14, font });
  return doc.save();
}

async function lock(algorithm: EncryptionAlgorithm, userPassword: string, ownerPassword = 'owner-secret'): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await makeDoc());
  doc.encrypt({ userPassword, ownerPassword, algorithm, allowWeakCryptography: true });
  return doc.save({ useObjectStreams: false });
}

async function text(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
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

const unlock = (bytes: Uint8Array, password: string) => unlockPdf({ name: 'slip.pdf', bytes }, 0, password);
const codeOf = async (p: Promise<unknown>) => {
  const e = await p.catch((err) => err);
  return e instanceof ToolError ? e.code : String(e);
};

describe('unlocking', () => {
  for (const algorithm of ['AES-256', 'AES-128', 'RC4-128', 'RC4-40'] as const) {
    it(`removes ${algorithm} with the user password or the owner password`, async () => {
      const locked = await lock(algorithm, 'pay2026');
      for (const pw of ['pay2026', 'owner-secret']) {
        const r = await unlock(locked, pw);
        expect(r.wasLocked).toBe(true);
        expect(Buffer.from(r.bytes).includes('/Encrypt')).toBe(false);
        expect(await text(r.bytes)).toEqual(['Made-up payslip', 'Page two']);
      }
    });
  }

  it('opens a file made by Protect PDF with a Hindi password', async () => {
    const locked = await protectPdf({ name: 'a.pdf', bytes: await makeDoc() }, 0, checkPasswords('पासवर्ड ₹१२३', 'पासवर्ड ₹१२३'));
    expect(await text((await unlock(locked, 'पासवर्ड ₹१२३')).bytes)).toEqual(['Made-up payslip', 'Page two']);
  });

  it('an empty box opens a file that only limits printing or copying', async () => {
    const limited = await lock('AES-256', '');
    for (const typed of ['', 'typed anyway']) {
      const r = await unlock(limited, typed);
      expect(r.wasLocked).toBe(true);
      expect(Buffer.from(r.bytes).includes('/Encrypt')).toBe(false);
    }
  });

  it('a PDF without a password comes back byte for byte', async () => {
    const plain = await makeDoc();
    const r = await unlock(plain, 'anything');
    expect(r.wasLocked).toBe(false);
    expect(r.bytes).toEqual(plain);
  });

  it('tries the typed form and the NFKC form of a password', () => {
    expect(candidates('ﬁle')).toEqual(['file', 'ﬁle', '']);
    expect(candidates('abc')).toEqual(['abc', '']);
    expect(candidates('')).toEqual(['']);
  });
});

describe('refusing', () => {
  it('a wrong or missing password is reported, never guessed', async () => {
    const locked = await lock('AES-256', 'right');
    expect(await codeOf(unlock(locked, 'wrong'))).toBe('wrong-password');
    expect(await codeOf(unlock(locked, ''))).toBe('wrong-password');
  });

  it('broken files are damaged or refused, never a crash', async () => {
    // Every file in the hostile set has a fixed, expected outcome. A cut-off PDF is damaged even without a password;
    // the locked one is opened with a wrong password, and photo.png (a real PDF without a password) has nothing to unlock.
    const expected = (name: string) => (name === 'locked.pdf' ? 'wrong-password' : pdfToolOutcome(name).split('@')[0]);
    for (const f of hostileFiles()) {
      const outcome = await unlock(f.bytes, 'x').then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? e.code : String(e)),
      );
      expect(outcome, f.name).toBe(expected(f.name));
    }
  });
});
