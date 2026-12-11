// Organize PDF pages: real outcomes. The new file has the kept pages in the new order (read with pdf.js), a deleted
// page's text is nowhere in the file's bytes, bookmarks and links follow their pages, and the grid's moves are right.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { deletePicked, moveBefore, moveStep, moveToEdge, orderValue, parseOrder } from '../../src/shell/pagegrid.ts';
import { organizePdf } from '../../src/tools/organize-pdf/organize.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

/** A PDF whose page n says "Page n SECRETn", page 1 links to the last page, and a bookmark points at each page. */
async function makeDoc(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const refs = [];
  for (let i = 1; i <= pages; i++) {
    // Uncompressed content, so a page's text can be searched for in the bytes.
    const page = doc.addPage([300, 400]);
    page.drawText(`Page ${i} SECRET${i}`, { x: 20, y: 350, size: 14, font });
    refs.push(page.ref);
  }
  const ctx = doc.context;
  const link = ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 100, 20], Dest: [refs[pages - 1]!, PDFName.of('Fit')] });
  doc.getPage(0).node.set(PDFName.of('Annots'), ctx.obj([ctx.register(link)]));
  const outlineRef = ctx.nextRef();
  const itemRefs = refs.map(() => ctx.nextRef());
  refs.forEach((r, i) => {
    const item = ctx.obj({ Title: PDFString.of(`Chapter ${i + 1}`), Parent: outlineRef, Dest: [r, PDFName.of('Fit')] }) as PDFDict;
    if (i > 0) item.set(PDFName.of('Prev'), itemRefs[i - 1]!);
    if (i < refs.length - 1) item.set(PDFName.of('Next'), itemRefs[i + 1]!);
    ctx.assign(itemRefs[i]!, item);
  });
  ctx.assign(outlineRef, ctx.obj({ Type: 'Outlines', First: itemRefs[0]!, Last: itemRefs.at(-1)!, Count: pages }));
  doc.catalog.set(PDFName.of('Outlines'), outlineRef);
  doc.setTitle('Report ₹');
  return doc.save({ useObjectStreams: false });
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

async function texts(doc: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join(''));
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

describe('page grid moves', () => {
  const order = [1, 2, 3, 4, 5];
  it('moves ticked pages one place, as a block where they touch, and stops at the ends', () => {
    expect(moveStep(order, new Set([3]), -1)).toEqual([1, 3, 2, 4, 5]);
    expect(moveStep(order, new Set([2, 3]), 1)).toEqual([1, 4, 2, 3, 5]);
    expect(moveStep(order, new Set([1, 4]), -1)).toEqual([1, 2, 4, 3, 5]);
    expect(moveStep(order, new Set([5]), 1)).toEqual(order);
  });

  it('moves ticked pages to the start or the end, and before a page (dragging)', () => {
    expect(moveToEdge(order, new Set([4, 2]), 'start')).toEqual([2, 4, 1, 3, 5]);
    expect(moveToEdge(order, new Set([1, 3]), 'end')).toEqual([2, 4, 5, 1, 3]);
    expect(moveBefore(order, new Set([5]), 2)).toEqual([1, 5, 2, 3, 4]);
    expect(moveBefore(order, new Set([1, 2]), null)).toEqual([3, 4, 5, 1, 2]);
    expect(moveBefore(order, new Set([2]), 2)).toEqual(order);
  });

  it('deletes ticked pages but never all of them', () => {
    expect(deletePicked(order, new Set([2, 4]))).toEqual([1, 3, 5]);
    expect(deletePicked(order, new Set(order))).toEqual(order);
  });

  it('writes and reads the order, refusing anything that is not a real page list', () => {
    expect(orderValue([1, 2, 3], 3)).toBe('');
    expect(orderValue([3, 1], 3)).toBe('3,1');
    expect(parseOrder('3,1', 3)).toEqual([2, 0]);
    expect(parseOrder('', 3)).toBeNull();
    for (const bad of ['0,1', '4', '1,1', 'a', '1,,2', '-1']) expect(parseOrder(bad, 3), bad).toBeNull();
  });
});

describe('Organize PDF pages', () => {
  it('saves the kept pages in the new order, text intact, deleted pages gone from the bytes', async () => {
    const r = await organizePdf({ name: 'report.pdf', bytes: await makeDoc(5) }, '4,1,2');
    expect([r.kept, r.deleted, r.unchanged]).toEqual([3, 2, false]);
    const doc = await open(r.bytes);
    expect(await texts(doc)).toEqual(['Page 4 SECRET4', 'Page 1 SECRET1', 'Page 2 SECRET2']);
    expect((await doc.getMetadata()).info).toMatchObject({ Title: 'Report ₹' });
    // Pages 3 and 5 are not hidden somewhere in the file: their text is not in it at all. Page 1's link pointed at
    // page 5, and even that did not drag page 5 along.
    const { inflateSync } = await import('node:zlib');
    const raw = new TextDecoder('latin1').decode(r.bytes);
    let all = raw;
    for (const m of raw.matchAll(/stream\r?\n/g)) {
      try {
        all += new TextDecoder('latin1').decode(inflateSync(r.bytes.subarray(m.index! + m[0].length)));
      } catch {
        // Not a Flate stream, or one that ends early: already searched as raw bytes.
      }
    }
    // pdf-lib writes page text as hex strings, so look for both spellings.
    const hex = (t: string) => Buffer.from(t, 'latin1').toString('hex');
    const has = (t: string) => all.includes(t) || all.toLowerCase().includes(hex(t));
    expect(has('SECRET4')).toBe(true);
    expect(has('SECRET3')).toBe(false);
    expect(has('SECRET5')).toBe(false);
  });

  it('bookmarks follow their pages and ones to deleted pages go; a link to a deleted page loses its target', async () => {
    const r = await organizePdf({ name: 'report.pdf', bytes: await makeDoc(4) }, '3,1');
    const doc = await open(r.bytes);
    const outline = (await doc.getOutline()) ?? [];
    expect(outline.map((o) => o.title)).toEqual(['Chapter 1', 'Chapter 3']);
    const pageOf = async (dest: unknown) => doc.getPageIndex((dest as unknown[])[0] as never);
    expect(await pageOf(outline[0]!.dest)).toBe(1);
    expect(await pageOf(outline[1]!.dest)).toBe(0);
    const out = await PDFDocument.load(r.bytes);
    const annots = out.getPage(1).node.lookup(PDFName.of('Annots'), PDFArray);
    const link = out.context.lookup(annots.get(0)) as PDFDict;
    expect(link.has(PDFName.of('Dest'))).toBe(false);
  });

  it('gives the original back when nothing changed, and refuses bad lists and locked files', async () => {
    const bytes = await makeDoc(2);
    const same = await organizePdf({ name: 'a.pdf', bytes }, '');
    expect(same.unchanged).toBe(true);
    expect(same.bytes).toEqual(bytes);
    expect(await errorOf(organizePdf({ name: 'a.pdf', bytes }, '3'))).toBe('bad-pages@0');
    expect(await errorOf(organizePdf({ name: 'a.pdf', bytes }, '1,1'))).toBe('bad-pages@0');
    expect(await errorOf(organizePdf({ name: 'locked.pdf', bytes: makeLockedPdf() }, '1'))).toBe('locked@0');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(organizePdf({ name: f.name, bytes: f.bytes }, '1'));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
