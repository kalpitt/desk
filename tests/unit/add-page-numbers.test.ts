// Add page numbers: real outcomes. Each numbered file is read back with pdf.js (not the library that wrote it):
// the number is real text, in the right place on the page as shown, and the page's own text is still there.
// Every test file is made up here (AGENTS.md rule 3).
import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { addPageNumbers, label, runs, toDigits, type NumberOptions } from '../../src/tools/add-page-numbers/numbers.ts';
import { woffToSfnt } from '../../src/tools/add-page-numbers/woff.ts';
import { pdfWithText } from '../support/pdf-text.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

const fonts = async () => ({
  latin: new Uint8Array(readFileSync('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff')),
  devanagari: new Uint8Array(readFileSync('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff')),
});

const base: NumberOptions = { position: 'bottom-center', format: 'number', digits: 'latin', start: 1, skipFirst: false, size: 11 };

async function makeDoc(pages: number, setup?: (doc: PDFDocument, i: number) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    doc.addPage([595, 842]).drawText(`Body text ${i}`, { x: 60, y: 400, size: 14, font });
    setup?.(doc, i - 1);
  }
  return doc.save();
}

interface Item {
  str: string;
  /** Position on the page as shown, from its top-left corner, in points. */
  x: number;
  y: number;
  /** Length of the text along its line, in points. */
  width: number;
}

async function read(bytes: Uint8Array): Promise<{ width: number; height: number; items: Item[] }[]> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const doc = await task.promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items: Item[] = [];
      for (const it of tc.items) {
        if (!('str' in it) || it.str.trim() === '') continue;
        const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]) as [number, number];
        items.push({ str: it.str, x, y, width: it.width });
      }
      out.push({ width: vp.width, height: vp.height, items });
    }
    return out;
  } finally {
    await task.destroy();
  }
}

const run = async (pdf: Uint8Array, opts: Partial<NumberOptions> = {}) => addPageNumbers({ name: 'doc.pdf', bytes: pdf }, 0, { ...base, ...opts }, fonts);

function numberItems(page: { items: Item[] }): Item[] {
  return page.items.filter((it) => !it.str.startsWith('Body'));
}

describe('labels', () => {
  it('writes each style, in either digits', () => {
    expect(label(3, 10, 'number', 'latin')).toBe('3');
    expect(label(3, 10, 'of-total', 'latin')).toBe('3 / 10');
    expect(label(3, 10, 'page-of-total', 'latin')).toBe('Page 3 of 10');
    expect(label(12, 120, 'of-total', 'devanagari')).toBe('१२ / १२०');
    expect(toDigits(1_234_567_890, 'devanagari')).toBe('१२३४५६७८९०');
    expect(runs('Page १२ of १२०')).toEqual([
      { text: 'Page ', devanagari: false },
      { text: '१२', devanagari: true },
      { text: ' of ', devanagari: false },
      { text: '१२०', devanagari: true },
    ]);
  });
});

describe('unpacking WOFF fonts', () => {
  it('gives a TrueType font with every table, and refuses broken files', async () => {
    const { latin } = await fonts();
    const ttf = woffToSfnt(latin);
    const dv = new DataView(ttf.buffer);
    const woffTables = new DataView(latin.buffer, latin.byteOffset).getUint16(12);
    expect(dv.getUint16(4)).toBe(woffTables);
    const tags = Array.from({ length: woffTables }, (_, i) => String.fromCharCode(...ttf.subarray(12 + i * 16, 16 + i * 16)));
    expect(tags).toEqual(expect.arrayContaining(['cmap', 'glyf', 'head', 'hmtx']));
    expect(() => woffToSfnt(new Uint8Array(60))).toThrow();
    expect(() => woffToSfnt(latin.subarray(0, 2000))).toThrow();
  });
});

describe('numbering', () => {
  it('puts a selectable number at the bottom middle of every page and keeps the page text', async () => {
    const r = await run(await makeDoc(3));
    expect(r.numbered).toBe(3);
    const pages = await read(r.bytes);
    pages.forEach((p, i) => {
      expect(p.items.map((it) => it.str)).toContain(`Body text ${i + 1}`);
      const [n] = numberItems(p);
      expect(n!.str).toBe(String(i + 1));
      expect(n!.y).toBeGreaterThan(p.height - 40);
      expect(Math.abs(n!.x - p.width / 2)).toBeLessThan(10);
    });
  });

  it('Hindi digits come out as Devanagari text that pdf.js can read', async () => {
    const pages = await read((await run(await makeDoc(12), { digits: 'devanagari', format: 'page-of-total' })).bytes);
    // pdf.js gives the spaces between runs as separate items, which read() drops.
    expect(numberItems(pages[11]!).map((it) => it.str).join('')).toBe('Page१२of१२');
    expect(numberItems(pages[0]!).map((it) => it.str).join('')).toBe('Page१of१२');
  });

  it('a skipped cover page gets no number, and numbering starts on page 2 with the first number', async () => {
    const r = await run(await makeDoc(4), { skipFirst: true, start: 5, format: 'of-total' });
    expect(r.numbered).toBe(3);
    const pages = await read(r.bytes);
    expect(numberItems(pages[0]!)).toEqual([]);
    expect(pages.slice(1).map((p) => numberItems(p).map((it) => it.str).join(''))).toEqual(['5 / 7', '6 / 7', '7 / 7']);
  });

  it('goes in each corner of the page as shown', async () => {
    const pdf = await makeDoc(1);
    for (const position of ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center'] as const) {
      const [p] = await read((await run(pdf, { position })).bytes);
      const [n] = numberItems(p!);
      expect(n!.y < 60, position).toBe(position.startsWith('top'));
      if (position.endsWith('left')) expect(n!.x, position).toBeLessThan(60);
      if (position.endsWith('right')) expect(n!.x, position).toBeGreaterThan(p!.width - 60);
    }
  });

  it('turned pages get the number at the bottom of the page as shown, reading left to right', async () => {
    const pdf = await makeDoc(4, (doc, i) => doc.getPage(i).setRotation(degrees([0, 90, 180, 270][i]!)));
    const pages = await read((await run(pdf, { format: 'page-of-total' })).bytes);
    pages.forEach((p, i) => {
      const items = numberItems(p);
      expect(items.map((it) => it.str).join(''), `page ${i + 1}`).toBe(`Page ${i + 1} of 4`);
      for (const it of items) expect(it.y, `page ${i + 1}`).toBeGreaterThan(p.height - 40);
      // Runs left to right on the page as shown, centred.
      const xs = items.map((it) => it.x);
      expect(xs).toEqual([...xs].sort((a, b) => a - b));
      const left = Math.min(...xs);
      const right = Math.max(...items.map((it) => it.x + it.width));
      expect(right - left, `page ${i + 1}`).toBeGreaterThan(20);
      expect(Math.abs((left + right) / 2 - p.width / 2), `page ${i + 1}`).toBeLessThan(10);
    });
  });

  it('keeps the number inside a crop box', async () => {
    const pdf = await makeDoc(1, (doc) => doc.getPage(0).setCropBox(40, 200, 300, 400));
    const [p] = await read((await run(pdf, { position: 'bottom-right' })).bytes);
    expect(p!.width).toBe(300);
    const [n] = numberItems(p!);
    expect(n!.x).toBeGreaterThan(200);
    expect(n!.x).toBeLessThan(300);
    expect(n!.y).toBeGreaterThan(360);
    expect(n!.y).toBeLessThan(400);
  });

  it('keeps the number inside a crop box written backwards, or one reaching past the page', async () => {
    // The same seen area as above (40..340 across, 200..600 up), with the corners given the other way round.
    const backwards = await makeDoc(1, (doc) => doc.getPage(0).setCropBox(340, 600, -300, -400));
    const [p] = await read((await run(backwards, { position: 'bottom-right' })).bytes);
    expect([p!.width, p!.height]).toEqual([300, 400]);
    const [n] = numberItems(p!);
    expect(n!.x).toBeGreaterThan(200);
    expect(n!.x).toBeLessThan(300);
    expect(n!.y).toBeGreaterThan(360);
    expect(n!.y).toBeLessThan(400);
    // A crop box that pokes past the media box: only the overlap is seen, and the number stays in it.
    const past = await makeDoc(1, (doc) => doc.getPage(0).setCropBox(-100, -100, 400, 500));
    const [q] = await read((await run(past, { position: 'bottom-right' })).bytes);
    const [m] = numberItems(q!);
    expect(m!.x).toBeLessThan(q!.width);
    expect(m!.y).toBeLessThan(q!.height);
    expect(m!.y).toBeGreaterThan(q!.height - 60);
  });

  it('keeps Hindi and ₹ body text exactly as it was', async () => {
    const lines = ['वेतन पर्ची ₹1,00,000.50', 'खाता: नकली-0001'];
    const before = pdfWithText([lines, ['दूसरा पृष्ठ ₹']]);
    const r = await run(before);
    expect(r.numbered).toBe(2);
    const pages = await read(r.bytes);
    expect(pages.map((p) => p.items.map((it) => it.str).join('|'))).toEqual([`${lines.join('|')}|1`, 'दूसरा पृष्ठ ₹|2']);
  });

  it('a one-page PDF with its cover left out comes back unchanged', async () => {
    const pdf = await makeDoc(1);
    const r = await run(pdf, { skipFirst: true });
    expect(r.numbered).toBe(0);
    expect(r.bytes).toEqual(pdf);
  });
});

describe('refusing bad files', () => {
  function codeOf(e: unknown): string {
    return e instanceof ToolError ? e.code : String(e);
  }

  it('every hostile file gets its exact outcome, never a crash', async () => {
    expect(codeOf(await run(makeLockedPdf()).catch((e) => e))).toBe('locked');
    for (const f of hostileFiles()) {
      const outcome = await run(f.bytes).then(
        () => 'ok',
        (e: unknown) => codeOf(e),
      );
      expect(outcome, f.name).toBe(pdfToolOutcome(f.name).split('@')[0]);
    }
  });
});
