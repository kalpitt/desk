// Merge PDFs with pdf-lib, keeping each file's bookmarks and its links between pages.
// pdf-lib's copyPages copies pages but not bookmarks, and a link to another page would point at a stray
// copy of that page outside the document. So before copying, every page reference inside a link is
// swapped for a marker; afterwards the markers become references to the right pages in the merged file.
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFObject,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFContext,
} from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { MAX_PDF_PAGES } from '../rotate-pdf/pages.ts';
import { carryForm } from './form-answers.ts';
import { carryLayers, markLayers } from './layers.ts';
import { leaveOut } from './leave-out.ts';

export interface MergeInput {
  name: string;
  bytes: ArrayBuffer | Uint8Array;
  /** Only these pages, in this order (0-based). Default: every page as it is. Organize pages uses it for one file. */
  pages?: readonly number[];
}

export interface MergeOptions {
  /** Add one top-level bookmark per file, with that file's own bookmarks under it. */
  fileBookmarks: boolean;
  /** Progress from 0 to 1, and the index of the file being merged (for "File 2 of 4"). */
  onProgress?: (value: number, file?: number) => void;
  /** The Creator written into the file. Default "Desk Merge PDF". */
  creator?: string;
  /** Told the number of pages in the merged file, once it is saved. */
  onPages?: (pages: number) => void;
}

/** Limits that keep a hostile file from using up the browser. */
export const LIMITS = {
  totalPages: 10_000,
  bookmarksPerFile: 20_000,
  bookmarkDepth: 32,
  nameTreeNodes: 50_000,
};

interface Target {
  /** Page index inside its own file. */
  page: number;
  /** The rest of the destination array, for example /XYZ left top zoom. */
  view: PDFObject[];
}

interface Bookmark {
  title: string;
  target: Target | null;
  open: boolean;
  children: Bookmark[];
}

const MARK = 'DeskMergePage';
const N = (s: string) => PDFName.of(s);

function text(obj: PDFObject | undefined): string | null {
  if (obj instanceof PDFString || obj instanceof PDFHexString) return obj.decodeText();
  return null;
}

/** Named destinations of a file (old /Dests dictionary and the /Names /Dests tree), read lazily. */
class NamedDests {
  private cache: Map<string, PDFObject> | null = null;
  private readonly doc: PDFDocument;
  constructor(doc: PDFDocument) {
    this.doc = doc;
  }

  get(name: string): PDFObject | undefined {
    if (!this.cache) this.cache = this.read();
    return this.cache.get(name);
  }

  private read(): Map<string, PDFObject> {
    const out = new Map<string, PDFObject>();
    const ctx = this.doc.context;
    const catalog = this.doc.catalog;
    const old = catalog.lookupMaybe(N('Dests'), PDFDict);
    if (old) for (const [k, v] of old.entries()) out.set(k.decodeText(), v);
    const names = catalog.lookupMaybe(N('Names'), PDFDict);
    const tree = names?.lookupMaybe(N('Dests'), PDFDict);
    if (!tree) return out;
    const seen = new Set<PDFDict>();
    const stack: PDFDict[] = [tree];
    while (stack.length > 0 && seen.size < LIMITS.nameTreeNodes) {
      const node = stack.pop()!;
      if (seen.has(node)) continue;
      seen.add(node);
      const pairs = node.lookupMaybe(N('Names'), PDFArray);
      if (pairs) {
        for (let i = 0; i + 1 < pairs.size(); i += 2) {
          const key = text(ctx.lookup(pairs.get(i)));
          if (key !== null) out.set(key, pairs.get(i + 1));
        }
      }
      const kids = node.lookupMaybe(N('Kids'), PDFArray);
      if (kids) for (let i = 0; i < kids.size(); i++) {
        const kid = ctx.lookup(kids.get(i));
        if (kid instanceof PDFDict) stack.push(kid);
      }
    }
    return out;
  }
}

/** Turn a destination (explicit array, name or string, or a dict with /D) into a page index and view. */
function resolveDest(dest: PDFObject | undefined, ctx: PDFContext, pageIndex: Map<PDFRef, number>, named: NamedDests, depth = 0): Target | null {
  if (dest === undefined || depth > 3) return null;
  const value = dest instanceof PDFRef ? ctx.lookup(dest) : dest;
  if (value instanceof PDFArray && value.size() > 0) {
    const first = value.get(0);
    const page = first instanceof PDFRef ? pageIndex.get(first) : undefined;
    if (page === undefined) return null;
    const view: PDFObject[] = [];
    for (let i = 1; i < value.size(); i++) view.push(ctx.lookup(value.get(i)) ?? PDFNull);
    return { page, view };
  }
  if (value instanceof PDFDict) return resolveDest(value.get(N('D')), ctx, pageIndex, named, depth + 1);
  const name = value instanceof PDFName ? value.decodeText() : text(value);
  if (name !== null) return resolveDest(named.get(name), ctx, pageIndex, named, depth + 1);
  return null;
}

/** The destination of an outline item or a link: /Dest, or a /GoTo action's /D. */
function destOf(item: PDFDict): { holder: PDFDict; key: string } | null {
  if (item.has(N('Dest'))) return { holder: item, key: 'Dest' };
  const action = item.lookupMaybe(N('A'), PDFDict);
  if (action && action.lookupMaybe(N('S'), PDFName) === N('GoTo') && action.has(N('D'))) return { holder: action, key: 'D' };
  return null;
}

function readBookmarks(doc: PDFDocument, pageIndex: Map<PDFRef, number>, named: NamedDests): Bookmark[] {
  const ctx = doc.context;
  const root = doc.catalog.lookupMaybe(N('Outlines'), PDFDict);
  if (!root) return [];
  const seen = new Set<PDFDict>();
  const walk = (parent: PDFDict, depth: number): Bookmark[] => {
    const items: Bookmark[] = [];
    if (depth > LIMITS.bookmarkDepth) return items;
    let node = parent.lookupMaybe(N('First'), PDFDict);
    while (node && !seen.has(node) && seen.size < LIMITS.bookmarksPerFile) {
      seen.add(node);
      const where = destOf(node);
      const count = node.lookupMaybe(N('Count'), PDFNumber);
      items.push({
        title: text(node.lookup(N('Title'))) ?? '',
        target: where ? resolveDest(where.holder.get(N(where.key)), ctx, pageIndex, named) : null,
        open: (count?.asNumber() ?? 0) > 0,
        children: walk(node, depth + 1),
      });
      node = node.lookupMaybe(N('Next'), PDFDict);
    }
    return items;
  };
  return walk(root, 0);
}

/**
 * Before copying: in every link on every page, replace the page reference with a marker name holding
 * the page index, and drop the annotation's back-pointer to its page (/P). Neither then drags a stray
 * copy of a page into the merged file. Links whose target cannot be found are left alone.
 */
function markLinks(doc: PDFDocument, pageIndex: Map<PDFRef, number>, named: NamedDests): void {
  const ctx = doc.context;
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(N('Annots'), PDFArray);
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = ctx.lookup(annots.get(i));
      if (!(annot instanceof PDFDict)) continue;
      annot.delete(N('P'));
      if (annot.lookupMaybe(N('Subtype'), PDFName) !== N('Link')) continue;
      const where = destOf(annot);
      if (!where) continue;
      // The same link object can sit on two pages; mark it once.
      const current = where.holder.lookup(N(where.key));
      if (current instanceof PDFArray && current.get(0) instanceof PDFName && (current.get(0) as PDFName).decodeText().startsWith(MARK)) continue;
      const target = resolveDest(where.holder.get(N(where.key)), ctx, pageIndex, named);
      if (!target) {
        // A link to a page that is not there: remove the destination rather than point at nothing.
        where.holder.delete(N(where.key));
        continue;
      }
      where.holder.set(N(where.key), ctx.obj([N(`${MARK}${target.page}`), ...target.view]));
    }
  }
}

/**
 * After copying: markers in the copied links become references to the merged file's pages. `refOf` gives the new
 * page for a page index of the source file, or undefined for a page left out (the link then loses its target).
 */
function fixLinks(out: PDFDocument, refOf: (sourcePage: number) => PDFRef | undefined, first: number, count: number): void {
  const ctx = out.context;
  const all = out.getPages();
  for (let p = first; p < first + count; p++) {
    const page = all[p]!;
    const annots = page.node.lookupMaybe(N('Annots'), PDFArray);
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = ctx.lookup(annots.get(i));
      if (!(annot instanceof PDFDict)) continue;
      annot.set(N('P'), page.ref);
      const where = destOf(annot);
      const dest = where ? where.holder.lookup(N(where.key)) : undefined;
      if (!(where && dest instanceof PDFArray && dest.size() > 0)) continue;
      const head = dest.get(0);
      if (!(head instanceof PDFName) || !head.decodeText().startsWith(MARK)) continue;
      const ref = refOf(Number(head.decodeText().slice(MARK.length)));
      if (ref) dest.set(0, ref);
      else where.holder.delete(N(where.key));
    }
  }
}

/** Write bookmarks into the merged file. Returns the number of visible items, for /Count. */
function writeOutline(out: PDFDocument, parent: PDFRef, items: readonly Bookmark[], pageRef: (t: Target) => PDFRef | undefined): { first?: PDFRef; last?: PDFRef; visible: number } {
  const ctx = out.context;
  const refs = items.map(() => ctx.nextRef());
  let visible = 0;
  items.forEach((item, i) => {
    const dict = ctx.obj({}) as PDFDict;
    dict.set(N('Title'), PDFHexString.fromText(item.title));
    dict.set(N('Parent'), parent);
    if (i > 0) dict.set(N('Prev'), refs[i - 1]!);
    if (i < refs.length - 1) dict.set(N('Next'), refs[i + 1]!);
    const ref = item.target ? pageRef(item.target) : undefined;
    if (item.target && ref) dict.set(N('Dest'), ctx.obj([ref, ...item.target.view]));
    const kids = writeOutline(out, refs[i]!, item.children, pageRef);
    if (kids.first && kids.last) {
      dict.set(N('First'), kids.first);
      dict.set(N('Last'), kids.last);
      dict.set(N('Count'), PDFNumber.of(item.open ? kids.visible : -kids.visible));
    }
    ctx.assign(refs[i]!, dict);
    visible += 1 + (item.open ? kids.visible : 0);
  });
  const result: { first?: PDFRef; last?: PDFRef; visible: number } = { visible };
  if (refs.length > 0) {
    result.first = refs[0]!;
    result.last = refs.at(-1)!;
  }
  return result;
}

/**
 * Copies pages of one opened file into a new one, as Split PDF does for each part: links between the copied pages go on
 * working, hidden layers stay hidden, and nothing of the pages left out comes along. `layers` is what `prepareCopy` gave.
 */
export async function copyKept(out: PDFDocument, doc: PDFDocument, keep: readonly number[], layers: readonly PDFRef[]): Promise<void> {
  const restore = leaveOut(doc, keep);
  try {
    const first = out.getPageCount();
    for (const page of await out.copyPages(doc, [...keep])) out.addPage(page);
    carryLayers(out, doc, layers);
    const at = new Map(keep.map((source, k) => [source, first + k]));
    const all = out.getPages();
    fixLinks(out, (source) => all[at.get(source) ?? -1]?.ref, first, keep.length);
    carryForm(out, doc, first);
  } finally {
    restore();
  }
}

/** Readies the links and layers of an opened file for `copyKept`. Once per file. Returns its layers. */
export function prepareCopy(doc: PDFDocument): PDFRef[] {
  try {
    markLinks(doc, new Map(doc.getPages().map((p, n) => [p.ref, n])), new NamedDests(doc));
  } catch {
    // A link written in a way nobody can follow: the pages are still copied, and that link stays dead.
  }
  return markLayers(doc);
}

function titleFor(name: string): string {
  return name.replace(/\.pdf$/i, '') || name;
}

/** Loads a PDF, refusing locked, empty and cut-off files with an error that names the file. Shared by the PDF tools. */
export async function openPdf(file: MergeInput, index: number): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(file.bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false, warnOnInvalidObjects: false });
  } catch {
    throw new ToolError('damaged', index);
  }
  if (doc.isEncrypted) throw new ToolError('locked', index);
  checkPdf(doc, index);
  return doc;
}

/**
 * The checks every PDF tool makes on a loaded, readable file: it has pages, not more than MAX_PDF_PAGES, and no page
 * whose contents are missing. Unlock PDF calls it on the file it decrypted.
 */
export function checkPdf(doc: PDFDocument, index: number): void {
  let count: number;
  try {
    count = doc.getPageCount();
  } catch {
    throw new ToolError('damaged', index);
  }
  if (count === 0) throw new ToolError('damaged', index);
  if (count > MAX_PDF_PAGES) throw new ToolError('too-complex', index);
  // A cut-off download often still has its page list but not the page contents. Merging it would give
  // blank pages without a word of warning, so a page whose contents are missing counts as damaged.
  for (const page of doc.getPages()) {
    const contents = page.node.get(N('Contents'));
    if (contents === undefined) continue;
    const parts = doc.context.lookup(contents);
    const list = parts instanceof PDFArray ? Array.from({ length: parts.size() }, (_, k) => parts.get(k)) : [contents];
    for (const part of list) {
      if (!(doc.context.lookup(part) instanceof PDFStream)) throw new ToolError('damaged', index);
    }
  }
}

/** Checks a page list against a file of `count` pages: whole numbers in range, each once, at least one. */
function checkOrder(order: readonly number[], count: number, index: number): void {
  const seen = new Set<number>();
  for (const p of order) {
    if (!Number.isInteger(p) || p < 0 || p >= count || seen.has(p)) throw new ToolError('bad-pages', index);
    seen.add(p);
  }
  if (order.length === 0) throw new ToolError('bad-pages', index);
}

/** Bookmarks pointed at their new pages. A bookmark to a page left out is dropped, and its children move up. */
function remap(items: readonly Bookmark[], newIndex: (sourcePage: number) => number | undefined): Bookmark[] {
  const out: Bookmark[] = [];
  for (const b of items) {
    const children = remap(b.children, newIndex);
    if (!b.target) {
      out.push({ ...b, children });
      continue;
    }
    const page = newIndex(b.target.page);
    if (page === undefined) out.push(...children);
    else out.push({ ...b, target: { page, view: b.target.view }, children });
  }
  return out;
}

export async function mergePdfs(files: readonly MergeInput[], { fileBookmarks, onProgress, onPages, creator = 'Desk Merge PDF' }: MergeOptions): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });
  const pageRefs: PDFRef[] = [];
  const outline: Bookmark[] = [];
  let totalPages = 0;

  for (const [i, file] of files.entries()) {
    onProgress?.((i / files.length) * 0.8, i);
    const doc = await openPdf(file, i);
    // One file in, one file out (Organize pages): it keeps its title.
    if (files.length === 1) {
      const title = doc.getTitle();
      if (title) out.setTitle(title);
    }
    const pages = doc.getPages();
    const order = file.pages ?? pages.map((_, n) => n);
    checkOrder(order, pages.length, i);
    totalPages += order.length;
    if (totalPages > LIMITS.totalPages) throw new ToolError('too-complex', i);
    const pageIndex = new Map<PDFRef, number>(pages.map((p, n) => [p.ref, n]));
    const named = new NamedDests(doc);
    const first = pageRefs.length;
    let bookmarks: Bookmark[];
    let copied;
    try {
      const layers = markLayers(doc);
      bookmarks = readBookmarks(doc, pageIndex, named);
      markLinks(doc, pageIndex, named);
      leaveOut(doc, order);
      copied = await out.copyPages(doc, [...order]);
      carryLayers(out, doc, layers);
    } catch (err) {
      if (err instanceof ToolError) throw new ToolError(err.code, i);
      throw new ToolError('damaged', i);
    }
    for (const page of copied) {
      out.addPage(page);
      pageRefs.push(page.ref);
    }
    // Where each page of this file ended up in the merged file.
    const position = new Map<number, number>(order.map((source, k) => [source, first + k]));
    fixLinks(out, (source) => {
      const at = position.get(source);
      return at === undefined ? undefined : pageRefs[at];
    }, first, copied.length);
    try {
      carryForm(out, doc, first);
    } catch {
      throw new ToolError('damaged', i);
    }

    const own = remap(bookmarks, (source) => position.get(source));
    if (fileBookmarks) outline.push({ title: titleFor(file.name), target: { page: first, view: [N('Fit')] }, open: false, children: own });
    else outline.push(...own);
    onProgress?.(((i + 1) / files.length) * 0.8, i);
  }

  if (outline.length > 0) {
    const root = out.context.nextRef();
    const top = writeOutline(out, root, outline, (t) => pageRefs[t.page]);
    const dict = out.context.obj({ Type: 'Outlines' }) as PDFDict;
    if (top.first && top.last) {
      dict.set(N('First'), top.first);
      dict.set(N('Last'), top.last);
      dict.set(N('Count'), PDFNumber.of(top.visible));
    }
    out.context.assign(root, dict);
    out.catalog.set(N('Outlines'), root);
    out.catalog.set(N('PageMode'), N('UseOutlines'));
  }

  out.setProducer('Desk (desk.kalpit.me)');
  out.setCreator(creator);
  const bytes = await out.save({ useObjectStreams: true });
  onProgress?.(1);
  onPages?.(totalPages);
  return bytes;
}
