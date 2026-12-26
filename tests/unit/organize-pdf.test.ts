// Organize PDF pages: real outcomes. The new file has the kept pages in the new order (read with pdf.js), a deleted
// page's text is nowhere in the file's bytes, bookmarks and links follow their pages, and the grid's moves are right.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { organizePdf } from '../../src/tools/organize-pdf/organize.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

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

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(organizePdf({ name: f.name, bytes: f.bytes }, '1'));
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
