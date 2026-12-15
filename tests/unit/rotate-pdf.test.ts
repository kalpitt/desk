// Rotate PDF: real outcomes. The result opens in pdf.js (not the library that wrote it), the chosen pages
// report the new rotation, and the text is still there. Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { MAX_PDF_PAGES, parsePages, pickPages } from '../../src/tools/rotate-pdf/pages.ts';
import { rotatePdf } from '../../src/tools/rotate-pdf/rotate.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

async function makeDoc(pages: number, startRotation = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText(`Page ${i}`, { x: 20, y: 350, size: 14, font });
    page.setRotation(degrees(startRotation));
  }
  return doc.save();
}

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const task of opened.splice(0)) await task.destroy();
});

async function open(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  opened.push(task);
  return task.promise;
}

async function rotations(bytes: Uint8Array): Promise<number[]> {
  const doc = await open(bytes);
  const out: number[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await doc.getPage(i)).rotate);
  return out;
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('page lists', () => {
  it('refuses a file with more than 10,000 pages before listing them', () => {
    expect(pickPages(parsePages(''), MAX_PDF_PAGES, 0)).toHaveLength(MAX_PDF_PAGES);
    expect(() => pickPages(parsePages('1'), MAX_PDF_PAGES + 1, 3)).toThrow(expect.objectContaining({ code: 'too-complex', fileIndex: 3 }));
    expect(() => pickPages(parsePages(''), 50_000_000, 0)).toThrow(expect.objectContaining({ code: 'too-complex' }));
  });

  it('reads numbers, ranges and open ranges, and an empty list means every page', () => {
    expect(parsePages('')).toEqual([{ from: 1, to: null }]);
    expect(parsePages(' 1, 3-5 ;8, 10- ')).toEqual([
      { from: 1, to: 1 },
      { from: 3, to: 5 },
      { from: 8, to: 8 },
      { from: 10, to: null },
    ]);
    // A dash typed by a phone keyboard or copied from a document.
    expect(parsePages('2\u20134')).toEqual([{ from: 2, to: 4 }]);
  });

  it('refuses lists it cannot read', () => {
    for (const bad of ['a', '0', '5-3', '1-2-3', ',', '-4', '1.5', 'all']) {
      expect(() => parsePages(bad), bad).toThrow(ToolError);
    }
  });

  it('picks each page once, and refuses pages the file does not have, naming the file', () => {
    expect(pickPages(parsePages('3, 1-3, 5-'), 6, 0)).toEqual([2, 0, 1, 4, 5]);
    expect(() => pickPages(parsePages('7'), 6, 2)).toThrow(expect.objectContaining({ code: 'bad-pages', fileIndex: 2 }));
  });
});

describe('Rotate PDF', () => {
  it('turns every page a quarter clockwise, saved in the file, text intact', async () => {
    const r = await rotatePdf({ name: 'scan ₹.pdf', bytes: await makeDoc(3) }, 0, 90, parsePages(''));
    expect(r.rotated).toBe(3);
    expect(await rotations(r.bytes)).toEqual([90, 90, 90]);
    const doc = await open(r.bytes);
    const text = await (await doc.getPage(2)).getTextContent();
    expect(text.items.map((it) => ('str' in it ? it.str : '')).join('')).toBe('Page 2');
  });

  it('turns only the listed pages, adding to a rotation already there', async () => {
    const r = await rotatePdf({ name: 'a.pdf', bytes: await makeDoc(4, 90) }, 0, 270, parsePages('2, 4'));
    expect(await rotations(r.bytes)).toEqual([90, 0, 90, 0]);
    const half = await rotatePdf({ name: 'a.pdf', bytes: await makeDoc(2, 270) }, 0, 180, parsePages('1'));
    expect(await rotations(half.bytes)).toEqual([90, 270]);
  });

  it('a page list beyond the end of the file names the file', async () => {
    expect(await errorOf(rotatePdf({ name: 'short.pdf', bytes: await makeDoc(2) }, 1, 90, parsePages('3')))).toBe('bad-pages@1');
  });

  it('a password-protected PDF is reported as locked', async () => {
    expect(await errorOf(rotatePdf({ name: 'locked.pdf', bytes: makeLockedPdf() }, 0, 90, parsePages('')))).toBe('locked@0');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(rotatePdf({ name: f.name, bytes: f.bytes }, 1, 90, parsePages('')));
      expect(code, f.name).toBe(pdfToolOutcome(f.name, 1));
    }
  });
});
