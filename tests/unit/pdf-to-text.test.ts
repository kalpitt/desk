// PDF to text: real outcomes with pdf.js in Node. Hindi and the rupee sign come out as typed, lines and pages
// stay apart. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { extractText, pageText, textOfPdf, trimLineEnd, type TextSource } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { ToolError } from '../../src/shell/errors.ts';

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
  it('drops trailing spaces fast, even 100,000 of them on one line', () => {
    expect(trimLineEnd('a b \t ')).toBe('a b');
    expect(trimLineEnd('   ')).toBe('');
    expect(trimLineEnd('₹ हिंदी')).toBe('₹ हिंदी');
    const line = 'x' + ' '.repeat(50_000) + 'y' + ' \t'.repeat(50_000);
    const start = performance.now();
    expect(pageText([{ str: line, hasEOL: true }, { str: ' '.repeat(100_000) + 'z' }])).toBe('x' + ' '.repeat(50_000) + 'y\n' + ' '.repeat(100_000) + 'z');
    expect(performance.now() - start).toBeLessThan(500);
  });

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

  it('keeps "25th" and "H2O" on their line, and reads sideways pages line by line', () => {
    // The pieces pdf.js gives for these lines, upright and on a page written up the paper.
    const upright = (size: number, x: number, y: number) => [size, 0, 0, size, x, y];
    const sideways = (size: number, x: number, y: number) => [0, size, -size, 0, 800 - y, x];
    // Turned half way round, where the angle of a piece can come out as plus or minus half a turn.
    const upsideDown = (size: number, x: number, y: number) => [-size, x % 2 < 1 ? 1e-9 : -1e-9, 0, -size, 600 - x, 800 - y];
    for (const at of [upright, sideways, upsideDown]) {
      expect(
        pageText([
          { str: 'Name', transform: at(12, 60, 700), width: 30 },
          { str: 'Amount', transform: at(12, 200, 700), width: 41, hasEOL: true },
          { str: 'Due on the 25', transform: at(12, 60, 650), width: 75.4 },
          { str: 'th', transform: at(7, 135.4, 655), width: 5.8 },
          { str: ' ', transform: at(7, 141.2, 655), width: 3.4 },
          { str: 'of March, H', transform: at(12, 144.6, 650), width: 62 },
          { str: '2', transform: at(7, 206.6, 647), width: 3.9 },
          { str: 'O', transform: at(12, 210.5, 650), width: 9 },
          { str: 'small row', transform: at(6, 60, 643), width: 40 },
          { str: 'next row', transform: at(6, 60, 636), width: 40 },
        ]),
        at.name,
      ).toBe('Name Amount\nDue on the 25th of March, H2O\nsmall row\nnext row');
    }
  });

  it('every hostile file gets its exact plain error through pdf.js, never a crash or a result', async () => {
    for (const f of hostileFiles()) {
      const task = getDocument({ data: Uint8Array.from(f.bytes), verbosity: 0 });
      opened.push(task);
      const code = await textOfPdf(task, parsePages(''), true).then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });

  it('a page that cannot be read is reported as damaged', async () => {
    const broken: TextSource = { numPages: 1, getPage: async () => Promise.reject(new Error('bad page')) };
    await expect(extractText(broken, parsePages(''), true)).rejects.toMatchObject({ code: 'damaged' });
  });
});
