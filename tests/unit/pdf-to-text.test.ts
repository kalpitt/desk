// PDF to text: real outcomes with pdf.js in Node. Hindi and the rupee sign come out as typed, lines and pages
// stay apart. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { extractText, pageText, type TextSource } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfWithText } from '../support/pdf-text.ts';

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const t of opened.splice(0)) await t.destroy();
});

async function open(bytes: Uint8Array): Promise<TextSource> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  opened.push(task);
  return (await task.promise) as unknown as TextSource;
}

describe('PDF to text', () => {
  it('Hindi and ₹ come out as typed, each line on its own line, pages marked', async () => {
    const doc = await open(pdfWithText([['वेतन पर्ची ₹1,00,000.50', 'Second line'], ['Page two text']]));
    expect(await extractText(doc, parsePages(''), true)).toBe('Page 1\n\nवेतन पर्ची ₹1,00,000.50\nSecond line\n\n\nPage 2\n\nPage two text');
  });

  it('only the pages listed, without page marks', async () => {
    const doc = await open(pdfWithText([['one'], ['two'], ['three']]));
    expect(await extractText(doc, parsePages('3, 1'), false)).toBe('three\n\none');
  });

  it('text drawn by pdf-lib with a standard font, words spaced as on the page', async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([300, 400]);
    page.drawText('Invoice 42', { x: 20, y: 350, size: 14, font });
    page.drawText('Total due', { x: 20, y: 320, size: 14, font });
    expect(await extractText(await open(await pdf.save()), parsePages(''), false)).toBe('Invoice 42\nTotal due');
  });

  it('a page with no text gives nothing', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([300, 400]);
    expect(await extractText(await open(await pdf.save()), parsePages(''), false)).toBe('');
  });

  it('joins pieces: a space for a gap, a new line for a new baseline, trailing spaces dropped', () => {
    expect(
      pageText([
        { str: 'Name:', transform: [1, 0, 0, 1, 10, 100], width: 30 },
        { str: 'Asha', transform: [1, 0, 0, 1, 45, 100], width: 20 },
        { str: 'Amount  ', transform: [1, 0, 0, 1, 10, 80], width: 40 },
        { type: 'beginMarkedContent' },
        { str: '₹500', transform: [1, 0, 0, 1, 50, 80], width: 20, hasEOL: true },
      ]),
    ).toBe('Name: Asha\nAmount  ₹500');
  });

  it('a page that cannot be read is reported as damaged', async () => {
    const broken: TextSource = { numPages: 1, getPage: async () => Promise.reject(new Error('bad page')) };
    await expect(extractText(broken, parsePages(''), true)).rejects.toMatchObject({ code: 'damaged' });
  });
});
