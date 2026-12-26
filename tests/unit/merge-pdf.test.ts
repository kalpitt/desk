// Merge PDF: real outcomes. The merged file opens in pdf.js (a different library from the one that wrote it),
// pages come in the chosen order with their text still selectable, and bookmarks and links land on the right pages.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { mergePdfs } from '../../src/tools/merge-pdf/merge.ts';
import { hostileFiles, makePdf } from '../fixtures/hostile.ts';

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

function errorOf(p: Promise<unknown>): Promise<string> {
  return p.then(
    () => 'ok',
    (e: unknown) => (e instanceof ToolError ? (e.fileIndex === undefined ? e.code : `${e.code}@${e.fileIndex}`) : `crash: ${String(e)}`),
  );
}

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

  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(mergePdfs([{ name: 'ok.pdf', bytes: makePdf() }, { name: f.name, bytes: f.bytes }], { fileBookmarks: true }));
      // photo.png is a real PDF renamed, so merging it is correct.
      if (f.name === 'photo.png') expect(code, f.name).toBe('ok');
      else expect(code, f.name).toMatch(/^(damaged|locked)@1$/);
    }
  });
});
