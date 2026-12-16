// Merge PDF: real outcomes. The merged file opens in pdf.js (a different library from the one that wrote it),
// pages come in the chosen order with their text still selectable, and bookmarks and links land on the right pages.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { LIMITS, mergePdfs, openPdf } from '../../src/tools/merge-pdf/merge.ts';
import { hostileFiles, makeLockedPdf, makePdf } from '../fixtures/hostile.ts';
import { pdfWithText } from '../support/pdf-text.ts';

interface Mark {
  title: string;
  page: number;
  children?: Mark[];
  /** Point at the page through a named destination instead of directly. */
  named?: boolean;
}

/** A PDF whose pages say "<label> page <n>", with optional bookmarks and a link from the first page to another page. */
async function makeDoc(label: string, pages: number, opts: { marks?: Mark[]; linkTo?: number; namedLink?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`${label} page ${i}`, { x: 20, y: 350, size: 14, font });
  const ctx = doc.context;
  const refs = doc.getPages().map((p) => p.ref);
  const named = ctx.obj({}) as PDFDict;
  const destFor = (page: number, useName: boolean) => {
    const explicit = ctx.obj([refs[page]!, PDFName.of('XYZ'), 0, 400, null]);
    if (!useName) return explicit;
    const key = `${label}-p${page}`;
    named.set(PDFName.of(key), explicit);
    return PDFName.of(key);
  };
  if (opts.marks) {
    const write = (parent: PDFRef, marks: Mark[]): { first: PDFRef; last: PDFRef; count: number } => {
      const own = marks.map(() => ctx.nextRef());
      marks.forEach((m, i) => {
        const d = ctx.obj({ Title: PDFHexString.fromText(m.title), Parent: parent, Dest: destFor(m.page, Boolean(m.named)) }) as PDFDict;
        if (i > 0) d.set(PDFName.of('Prev'), own[i - 1]!);
        if (i < own.length - 1) d.set(PDFName.of('Next'), own[i + 1]!);
        if (m.children?.length) {
          const k = write(own[i]!, m.children);
          d.set(PDFName.of('First'), k.first);
          d.set(PDFName.of('Last'), k.last);
          d.set(PDFName.of('Count'), ctx.obj(k.count));
        }
        ctx.assign(own[i]!, d);
      });
      return { first: own[0]!, last: own.at(-1)!, count: marks.length };
    };
    const root = ctx.nextRef();
    const top = write(root, opts.marks);
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: top.first, Last: top.last, Count: top.count }));
    doc.catalog.set(PDFName.of('Outlines'), root);
  }
  if (opts.linkTo !== undefined) {
    const link = ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [20, 300, 200, 330], Border: [0, 0, 0], Dest: destFor(opts.linkTo, Boolean(opts.namedLink)) });
    doc.getPages()[0]!.node.set(PDFName.of('Annots'), ctx.obj([ctx.register(link)]));
  }
  if (named.entries().length > 0) doc.catalog.set(PDFName.of('Dests'), ctx.register(named));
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

async function pageTexts(doc: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(''));
  }
  return out;
}

/** Page index (0-based) that a destination from pdf.js points at. */
async function pageOf(doc: PDFDocumentProxy, dest: string | unknown[] | null): Promise<number> {
  const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
  if (!explicit) return -1;
  return doc.getPageIndex(explicit[0] as { num: number; gen: number });
}

interface OutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineNode[];
}

async function outlineSummary(doc: PDFDocumentProxy, items: OutlineNode[] | null): Promise<unknown[]> {
  const out: unknown[] = [];
  for (const it of items ?? []) {
    const kids = await outlineSummary(doc, it.items);
    out.push(kids.length > 0 ? [it.title, await pageOf(doc, it.dest), kids] : [it.title, await pageOf(doc, it.dest)]);
  }
  return out;
}

function errorOf(p: Promise<unknown>): Promise<string> {
  return p.then(
    () => 'ok',
    (e: unknown) => (e instanceof ToolError ? (e.fileIndex === undefined ? e.code : `${e.code}@${e.fileIndex}`) : `crash: ${String(e)}`),
  );
}

describe('openPdf', () => {
  it('refuses a PDF with more than 10,000 pages, for every PDF tool that opens files with it', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i <= 10_000; i++) doc.addPage([10, 10]);
    const bytes = await doc.save();
    await expect(openPdf({ name: 'many.pdf', bytes }, 2)).rejects.toMatchObject({ code: 'too-complex', fileIndex: 2 });
    doc.removePage(0);
    expect((await openPdf({ name: 'max.pdf', bytes: await doc.save() }, 0)).getPageCount()).toBe(10_000);
  }, 60_000);
});

describe('mergePdfs', () => {
  it('puts every page in the chosen order, and the text stays selectable', async () => {
    const files = [
      { name: 'b.pdf', bytes: await makeDoc('Bravo', 2) },
      { name: 'a.pdf', bytes: await makeDoc('Alpha', 1) },
      { name: 'c.pdf', bytes: await makeDoc('Charlie', 3) },
    ];
    const merged = await open(await mergePdfs(files, { fileBookmarks: false }));
    expect(await pageTexts(merged)).toEqual([
      'Bravo page 1', 'Bravo page 2', 'Alpha page 1', 'Charlie page 1', 'Charlie page 2', 'Charlie page 3',
    ]);
  });

  it('keeps page sizes', async () => {
    const big = await PDFDocument.create();
    big.addPage([842, 595]);
    const merged = await open(await mergePdfs([{ name: 'a.pdf', bytes: await makeDoc('A', 1) }, { name: 'land.pdf', bytes: await big.save() }], { fileBookmarks: false }));
    const vp = (await merged.getPage(2)).getViewport({ scale: 1 });
    expect([vp.width, vp.height]).toEqual([842, 595]);
  });

  it("keeps each file's bookmarks, pointing at the right merged pages, nested under a bookmark per file", async () => {
    const files = [
      { name: 'Intro.pdf', bytes: await makeDoc('Intro', 2, { marks: [{ title: 'Start', page: 1 }] }) },
      {
        name: 'रिपोर्ट ₹ 2026.pdf',
        bytes: await makeDoc('Report', 3, {
          marks: [
            { title: 'Summary', page: 0 },
            { title: 'Costs in ₹', page: 1, children: [{ title: 'लागत', page: 2, named: true }] },
          ],
        }),
      },
      { name: 'plain.pdf', bytes: await makeDoc('Plain', 1) },
    ];
    const merged = await open(await mergePdfs(files, { fileBookmarks: true }));
    expect(await outlineSummary(merged, (await merged.getOutline()) as OutlineNode[])).toEqual([
      ['Intro', 0, [['Start', 1]]],
      ['रिपोर्ट ₹ 2026', 2, [['Summary', 2], ['Costs in ₹', 3, [['लागत', 4]]]]],
      ['plain', 5],
    ]);
  });

  it('without a bookmark per file, the files\' own bookmarks sit at the top level', async () => {
    const files = [
      { name: 'one.pdf', bytes: await makeDoc('One', 2, { marks: [{ title: 'One B', page: 1 }] }) },
      { name: 'two.pdf', bytes: await makeDoc('Two', 2, { marks: [{ title: 'Two A', page: 0, named: true }] }) },
    ];
    const merged = await open(await mergePdfs(files, { fileBookmarks: false }));
    expect(await outlineSummary(merged, (await merged.getOutline()) as OutlineNode[])).toEqual([
      ['One B', 1],
      ['Two A', 2],
    ]);
  });

  it('keeps links between pages working, including named ones, and adds no stray pages', async () => {
    const files = [
      { name: 'one.pdf', bytes: await makeDoc('One', 2, { linkTo: 1 }) },
      { name: 'two.pdf', bytes: await makeDoc('Two', 3, { linkTo: 2, namedLink: true }) },
    ];
    const bytes = await mergePdfs(files, { fileBookmarks: false });
    const merged = await open(bytes);
    const linkTarget = async (page: number) => {
      const annots = (await (await merged.getPage(page)).getAnnotations()) as { subtype: string; dest: string | unknown[] }[];
      const link = annots.find((a) => a.subtype === 'Link');
      return link ? pageOf(merged, link.dest) : -2;
    };
    expect(await linkTarget(1)).toBe(1); // One page 1 -> One page 2
    expect(await linkTarget(3)).toBe(4); // Two page 1 -> Two page 3 (merged index 4)

    // pdf-lib's plain copy would add a hidden copy of each linked page. Count every page object in the file.
    const raw = await PDFDocument.load(bytes);
    const pageObjects = raw.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Page'));
    expect(pageObjects.length).toBe(5);
    // Every link annotation points back at the page it sits on.
    for (const page of raw.getPages()) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      for (let i = 0; i < (annots?.size() ?? 0); i++) expect(raw.context.lookup(annots!.get(i), PDFDict).get(PDFName.of('P'))).toBe(page.ref);
    }
  });

  it('reports progress up to 1, and which file it is on', async () => {
    const seen: number[] = [];
    const files: (number | undefined)[] = [];
    await mergePdfs([{ name: 'a.pdf', bytes: makePdf('A') }, { name: 'b.pdf', bytes: makePdf('B') }], {
      fileBookmarks: true,
      onProgress: (v, file) => {
        seen.push(v);
        files.push(file);
      },
    });
    expect(seen.at(-1)).toBe(1);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    // File 1 is reported before file 2, and saving (the last step) belongs to no single file.
    expect(files).toEqual([0, 0, 1, 1, undefined]);
  });

  it('merges the shared fixture PDFs and keeps each page text', async () => {
    const merged = await open(await mergePdfs([{ name: 'a.pdf', bytes: makePdf('First file') }, { name: 'b.pdf', bytes: makePdf('Second file') }], { fileBookmarks: true }));
    expect(await pageTexts(merged)).toEqual(['First file', 'Second file']);
  });

  it('keeps Hindi and ₹ page text exactly, from every file, in order', async () => {
    const a = pdfWithText([['वेतन पर्ची ₹1,00,000.50']]);
    const b = pdfWithText([['दूसरी फ़ाइल ₹950'], ['Page two']]);
    const merged = await open(await mergePdfs([{ name: 'a.pdf', bytes: a }, { name: 'b.pdf', bytes: b }], { fileBookmarks: false }));
    expect(await pageTexts(merged)).toEqual(['वेतन पर्ची ₹1,00,000.50', 'दूसरी फ़ाइल ₹950', 'Page two']);
  });

  it('names the locked or damaged file instead of failing silently', async () => {
    const good = makePdf();
    const pdf = makePdf();
    expect(await errorOf(mergePdfs([{ name: 'a.pdf', bytes: good }, { name: 'locked.pdf', bytes: makeLockedPdf() }], { fileBookmarks: true }))).toBe('locked@1');
    expect(await errorOf(mergePdfs([{ name: 'cut.pdf', bytes: pdf.subarray(0, pdf.length / 2) }, { name: 'a.pdf', bytes: good }], { fileBookmarks: true }))).toBe('damaged@0');
  });

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(mergePdfs([{ name: 'ok.pdf', bytes: makePdf() }, { name: f.name, bytes: f.bytes }], { fileBookmarks: true }));
      // photo.png is a real PDF renamed, so merging it is correct.
      if (f.name === 'photo.png') expect(code, f.name).toBe('ok');
      else expect(code, f.name).toMatch(/^(damaged|locked)@1$/);
    }
  });

  it('refuses more pages than the limit, naming the file that went over', async () => {
    const before = LIMITS.totalPages;
    LIMITS.totalPages = 4;
    try {
      const code = await errorOf(mergePdfs([{ name: 'a.pdf', bytes: await makeDoc('A', 3) }, { name: 'b.pdf', bytes: await makeDoc('B', 2) }], { fileBookmarks: true }));
      expect(code).toBe('too-complex@1');
    } finally {
      LIMITS.totalPages = before;
    }
  });

  it('does not loop forever on a bookmark list that points back at itself', async () => {
    const bytes = await makeDoc('Loop', 2, { marks: [{ title: 'A', page: 0 }, { title: 'B', page: 1 }] });
    const doc = await PDFDocument.load(bytes);
    const root = doc.catalog.lookup(PDFName.of('Outlines'), PDFDict);
    const last = root.get(PDFName.of('Last')) as PDFRef;
    // B's Next points back at A, and A's First at A: both cycles.
    doc.context.lookup(last, PDFDict).set(PDFName.of('Next'), root.get(PDFName.of('First'))!);
    doc.context.lookup(root.get(PDFName.of('First')) as PDFRef, PDFDict).set(PDFName.of('First'), root.get(PDFName.of('First'))!);
    const looped = await doc.save();
    const merged = await open(await mergePdfs([{ name: 'loop.pdf', bytes: looped }, { name: 'b.pdf', bytes: makePdf() }], { fileBookmarks: false }));
    const titles = ((await merged.getOutline()) as OutlineNode[]).map((o) => o.title);
    expect(titles).toEqual(['A', 'B']);
  });
});
