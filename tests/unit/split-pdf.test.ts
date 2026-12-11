// Split PDF: real outcomes. Each part opens in pdf.js (not the library that wrote it) and holds the right pages,
// with their text still selectable. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { MAX_PARTS, MAX_TOTAL_PAGES, partsFor, splitPdf } from '../../src/tools/split-pdf/split.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

async function makeDoc(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Page ${i}`, { x: 20, y: 350, size: 14, font });
  return doc.save();
}

async function texts(bytes: Uint8Array): Promise<string[]> {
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

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('Split PDF: plans', () => {
  it('one part per range, open ranges run to the end, with labels for the names', () => {
    expect(partsFor({ mode: 'ranges', ranges: parsePages('1-3, 4, 5-') }, 7, 0)).toEqual([
      { pages: [0, 1, 2], label: 'pages-1-3' },
      { pages: [3], label: 'page-4' },
      { pages: [4, 5, 6], label: 'pages-5-7' },
    ]);
  });

  it('every N pages, with a shorter last part', () => {
    expect(partsFor({ mode: 'every', size: 3 }, 7, 0).map((p) => p.label)).toEqual(['pages-1-3', 'pages-4-6', 'page-7']);
    expect(partsFor({ mode: 'every', size: 1 }, 3, 0).map((p) => p.pages)).toEqual([[0], [1], [2]]);
  });

  it('chosen pages go into one part, in the order typed', () => {
    expect(partsFor({ mode: 'pick', ranges: parsePages('5, 2-3') }, 6, 0)).toEqual([{ pages: [4, 1, 2], label: 'pages-5-2-3' }]);
  });

  it('refuses pages past the end, and too many parts', () => {
    expect(() => partsFor({ mode: 'ranges', ranges: parsePages('1-9') }, 4, 0)).toThrow(expect.objectContaining({ code: 'bad-pages' }));
    expect(() => partsFor({ mode: 'every', size: 1 }, MAX_PARTS + 1, 0)).toThrow(expect.objectContaining({ code: 'too-complex' }));
  });

  it('overlapping ranges cannot copy the file over and over without limit', () => {
    const count = 5_000;
    expect(() => partsFor({ mode: 'ranges', ranges: parsePages('1-, 1-, 1-') }, count, 0)).toThrow(expect.objectContaining({ code: 'too-complex' }));
    expect(partsFor({ mode: 'ranges', ranges: parsePages('1-, 1-') }, MAX_TOTAL_PAGES / 2, 0)).toHaveLength(2);
  });
});

describe('Split PDF: files', () => {
  it('each part holds exactly its pages, text still selectable', async () => {
    const parts = await splitPdf({ name: 'वेतन ₹.pdf', bytes: await makeDoc(6) }, 0, { mode: 'ranges', ranges: parsePages('1-2, 3-') });
    expect(parts.map((p) => p.label)).toEqual(['pages-1-2', 'pages-3-6']);
    expect(await texts(parts[0]!.bytes)).toEqual(['Page 1', 'Page 2']);
    expect(await texts(parts[1]!.bytes)).toEqual(['Page 3', 'Page 4', 'Page 5', 'Page 6']);
  });

  it('pulls chosen pages into one file, in the order typed', async () => {
    const [part] = await splitPdf({ name: 'a.pdf', bytes: await makeDoc(5) }, 0, { mode: 'pick', ranges: parsePages('4, 1') });
    expect(await texts(part!.bytes)).toEqual(['Page 4', 'Page 1']);
  });

  it('stops when the parts together would hold too many bytes', async () => {
    const bytes = await makeDoc(4);
    const r = splitPdf({ name: 'a.pdf', bytes }, 0, { mode: 'ranges', ranges: parsePages('1-, 1-, 1-') }, () => {}, { maxOutputBytes: bytes.byteLength * 2 });
    await expect(r).rejects.toMatchObject({ code: 'too-complex', fileIndex: 0 });
  });

  it('reports progress per part', async () => {
    const seen: string[] = [];
    await splitPdf({ name: 'a.pdf', bytes: await makeDoc(3) }, 0, { mode: 'every', size: 1 }, (d, t) => seen.push(`${d}/${t}`));
    expect(seen).toEqual(['1/3', '2/3', '3/3']);
  });

  it('locked and hostile files get a code, never a crash', async () => {
    expect(await errorOf(splitPdf({ name: 'locked.pdf', bytes: makeLockedPdf() }, 0, { mode: 'every', size: 1 }))).toBe('locked@0');
    for (const f of hostileFiles()) {
      const code = await errorOf(splitPdf({ name: f.name, bytes: f.bytes }, 0, { mode: 'every', size: 1 }));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
