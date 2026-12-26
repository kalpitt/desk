// Keeps what belongs to a left-out page out of the copy. pdf-lib copies a page with everything it refers to, and a
// page can refer to other pages in ways nobody sees: a button that jumps to a page, form fields on many pages under
// one parent field, or one list of pictures shared by the whole file. So while the kept pages are copied, the left-out
// pages and their form fields are blanked in the opened file, and picture lists are cut to what each page uses.
// `restore` puts everything back, because Split PDF copies from the same opened file once per part.
import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNull,
  PDFRawStream,
  PDFRef,
  PDFStream,
  decodePDFRawStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from '@cantoo/pdf-lib';

const N = (s: string) => PDFName.of(s);
/** Parent fields above one form field; a real form has two or three. Guards against a loop. */
const MAX_FIELD_DEPTH = 32;
/** The parts of a page's resources that can hold another page's content. */
const PICTURES = ['XObject', 'Pattern'] as const;

function dictOf(ctx: PDFContext, obj: PDFObject | undefined): PDFDict | undefined {
  const value = ctx.lookup(obj);
  if (value instanceof PDFDict) return value;
  return value instanceof PDFStream ? value.dict : undefined;
}

/** The annotations of a page and every form field above them, as references where the file has references. */
function annotsAndFields(ctx: PDFContext, page: PDFDict): Set<PDFObject> {
  const out = new Set<PDFObject>();
  const annots = ctx.lookup(page.get(N('Annots')));
  if (!(annots instanceof PDFArray)) return out;
  for (const entry of annots.asArray()) {
    let node: PDFObject | undefined = entry;
    for (let depth = 0; node !== undefined && depth < MAX_FIELD_DEPTH; depth++) {
      out.add(node);
      node = dictOf(ctx, node)?.get(N('Parent'));
    }
  }
  return out;
}

/** Every picture and pattern a page's resources list. */
function pictures(ctx: PDFContext, page: PDFPage['node']): PDFObject[] {
  const resources = page.Resources();
  return PICTURES.flatMap((key) => dictOf(ctx, resources?.get(N(key)))?.values() ?? []);
}

/** Names written in a content stream, such as /Im1. Undefined when the stream cannot be read. */
function addNames(stream: PDFObject | undefined, names: Set<string>): boolean {
  if (!(stream instanceof PDFRawStream)) return false;
  let bytes: Uint8Array;
  try {
    bytes = decodePDFRawStream(stream).decode();
  } catch {
    return false;
  }
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0x2f) continue;
    let name = '';
    // A name runs to the next white space or bracket. PDFName.of reads its #20 style escapes.
    for (i++; i < bytes.length && bytes[i]! > 0x20 && !'()<>[]{}/%'.includes(String.fromCharCode(bytes[i]!)); i++) name += String.fromCharCode(bytes[i]!);
    i--;
    names.add(PDFName.of(name).asString());
  }
  return true;
}

/** Streams that draw with the page's own resources because they have none: old forms, patterns and form field looks. */
function borrowers(ctx: PDFContext, page: PDFDict): PDFStream[] {
  const out: PDFStream[] = [];
  const annots = ctx.lookup(page.get(N('Annots')));
  if (!(annots instanceof PDFArray)) return out;
  for (const entry of annots.asArray()) {
    const looks = dictOf(ctx, dictOf(ctx, entry)?.get(N('AP')));
    for (const look of looks?.values() ?? []) {
      const value = ctx.lookup(look);
      const states = value instanceof PDFDict ? value.values().map((v) => ctx.lookup(v)) : [value];
      for (const s of states) if (s instanceof PDFStream && !s.dict.has(N('Resources'))) out.push(s);
    }
  }
  return out;
}

/** A copy of the page's resources without the pictures it never draws, or undefined when it is safer to keep them all. */
function usedResources(ctx: PDFContext, page: PDFDict, resources: PDFDict): PDFDict | undefined {
  const fonts = dictOf(ctx, resources.get(N('Font')));
  for (const f of fonts?.values() ?? []) {
    const font = dictOf(ctx, f);
    // The letters of such a font are small drawings that may use the page's pictures.
    if (font && ctx.lookup(font.get(N('Subtype'))) === N('Type3') && !font.has(N('Resources'))) return undefined;
  }
  const contents = ctx.lookup(page.get(N('Contents')));
  const names = new Set<string>();
  const queue: (PDFObject | undefined)[] = contents instanceof PDFArray ? contents.asArray().map((c) => ctx.lookup(c)) : contents ? [contents] : [];
  queue.push(...borrowers(ctx, page));
  const seen = new Set<PDFObject | undefined>();
  const lists = PICTURES.flatMap((key) => dictOf(ctx, resources.get(N(key))) ?? []);
  while (queue.length > 0) {
    const stream = queue.pop();
    if (seen.has(stream)) continue;
    seen.add(stream);
    if (!addNames(stream, names)) return undefined;
    for (const list of lists) {
      for (const [key, value] of list.entries()) {
        const drawn = ctx.lookup(value);
        const draws = drawn instanceof PDFStream && ctx.lookup(drawn.dict.get(N('Subtype'))) !== N('Image') && !drawn.dict.has(N('Resources'));
        if (draws && names.has(key.asString())) queue.push(drawn);
      }
    }
  }
  const out = resources.clone(ctx);
  for (const key of PICTURES) {
    const list = dictOf(ctx, resources.get(N(key)));
    if (!list) continue;
    const kept = ctx.obj({}) as PDFDict;
    for (const [name, value] of list.entries()) if (names.has(name.asString())) kept.set(name, value);
    out.set(N(key), kept);
  }
  return out;
}

/**
 * Readies an opened file so that copying the pages in `keep` (0-based) brings nothing of the other pages along.
 * Returns a function that undoes it. With every page kept there is nothing to do.
 */
export function leaveOut(doc: PDFDocument, keep: readonly number[]): () => void {
  const ctx = doc.context;
  const pages = doc.getPages();
  const kept = new Set(keep);
  if (kept.size === pages.length) return () => {};

  const undo: (() => void)[] = [];
  const setEntry = (dict: PDFDict, key: PDFName, value: PDFObject) => {
    const before = dict.get(key);
    dict.set(key, value);
    undo.push(() => (before === undefined ? dict.delete(key) : dict.set(key, before)));
  };
  const blank = (ref: PDFRef) => {
    const before = ctx.lookup(ref) ?? PDFNull;
    ctx.assign(ref, PDFNull);
    undo.push(() => ctx.assign(ref, before));
  };

  const needed = new Set<PDFObject>();
  for (const n of kept) for (const obj of annotsAndFields(ctx, pages[n]!.node)) needed.add(obj);

  // A parent field keeps only the fields that are on a kept page.
  for (const obj of needed) {
    const field = dictOf(ctx, obj);
    const kids = field && ctx.lookup(field.get(N('Kids')));
    if (field && kids instanceof PDFArray) setEntry(field, N('Kids'), ctx.obj(kids.asArray().filter((k) => needed.has(k))));
  }

  // Only a page that lists a left-out page's pictures has to be read.
  const theirs = new Set(pages.flatMap((page, n) => (kept.has(n) ? [] : pictures(ctx, page.node))));
  for (const n of kept) {
    const page = pages[n]!.node;
    if (!pictures(ctx, page).some((p) => theirs.has(p))) continue;
    const resources = page.Resources();
    const used = resources && usedResources(ctx, page, resources);
    if (used) setEntry(page, N('Resources'), used);
  }

  const gone = new Set<PDFRef>();
  for (const [n, page] of pages.entries()) {
    if (kept.has(n)) continue;
    gone.add(page.ref);
    for (const obj of annotsAndFields(ctx, page.node)) if (obj instanceof PDFRef && !needed.has(obj)) gone.add(obj);
  }
  for (const ref of gone) blank(ref);

  return () => {
    for (const step of undo.reverse()) step();
  };
}
