// Hindi and ₹ in a page's own text survive every PDF tool that keeps pages: the result, read with pdf.js (not the
// library that wrote it), gives back the same text on the same pages. Every file is made up here (AGENTS.md rule 3).
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { organizePdf } from '../../src/tools/organize-pdf/organize.ts';
import { protectPdf } from '../../src/tools/protect-pdf/protect.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { rotatePdf } from '../../src/tools/rotate-pdf/rotate.ts';
import { signPdf } from '../../src/tools/sign-pdf/sign.ts';
import { splitPdf } from '../../src/tools/split-pdf/split.ts';
import { unlockPdf } from '../../src/tools/unlock-pdf/unlock.ts';
import { watermarkPdf } from '../../src/tools/watermark-pdf/stamp.ts';
import { photo, storedPng } from '../support/images.ts';
import { pdfWithText } from '../support/pdf-text.ts';

const ONE = 'वेतन पर्ची: कुल ₹1,00,000.50';
const TWO = 'श्री गणेश, किताब ₹५००';
const file = () => ({ name: 'पर्ची ₹.pdf', bytes: pdfWithText([[ONE], [TWO]]) });
const picture = () => new Uint8Array(storedPng(photo(80, 20)));

async function texts(bytes: Uint8Array, password?: string): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0, ...(password === undefined ? {} : { password }) });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      out.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join(''));
    }
    return out;
  } finally {
    await task.destroy();
  }
}

describe('Hindi and ₹ in page text survive', () => {
  it('Organize pages, in the new order', async () => {
    expect(await texts((await organizePdf(file(), '2,1')).bytes)).toEqual([TWO, ONE]);
  });

  it('Rotate PDF', async () => {
    expect(await texts((await rotatePdf(file(), 0, 90, parsePages(''))).bytes)).toEqual([ONE, TWO]);
  });

  it('Split PDF, each page in its own part', async () => {
    const parts = await splitPdf(file(), 0, { mode: 'every', size: 1 });
    expect(await Promise.all(parts.map((p) => texts(p.bytes)))).toEqual([[ONE], [TWO]]);
  });

  it('Sign PDF', async () => {
    expect(await texts(await signPdf(file(), { name: 'signature.png', type: 'image/png', bytes: picture().buffer }, 1, ''))).toEqual([ONE, TWO]);
  });

  it('Add watermark to PDF', async () => {
    const r = await watermarkPdf(file(), 0, { bytes: picture(), kind: 'png', aspect: 0.25 }, { place: 'center', size: 0.5, opacity: 0.3, pages: parsePages('') });
    expect(await texts(r.bytes)).toEqual([ONE, TWO]);
  });

  it('Protect PDF, and Unlock PDF after it', async () => {
    const locked = await protectPdf(file(), 0, 'river horse 42');
    expect(await texts(locked, 'river horse 42')).toEqual([ONE, TWO]);
    const open = await unlockPdf({ name: 'locked.pdf', bytes: locked }, 0, 'river horse 42');
    expect(open.wasLocked).toBe(true);
    expect(await texts(open.bytes)).toEqual([ONE, TWO]);
  });
});
