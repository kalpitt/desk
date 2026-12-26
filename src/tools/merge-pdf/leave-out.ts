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
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { LIMITS, readContent } from './content.ts';

const N = (s: string) => PDFName.of(s);
/** Parent fields above one form field; a real form has two or three. Guards against a loop. */
const MAX_FIELD_DEPTH = 32;
/** Drawings inside drawings, each with its own list of pictures. */
const MAX_DRAWING_DEPTH = 32;
/** The parts of a page's resources that can hold another page's content. ExtGState can hold a drawing used as a mask. */
const LISTS = ['XObject', 'Pattern', 'ExtGState'] as const;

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

/** The drawing an entry of a list stands for: itself, or the mask inside a graphics state. As written, often a reference. */
function drawingOf(ctx: PDFContext, entry: PDFObject): PDFObject | undefined {
  const value = ctx.lookup(entry);
  if (value instanceof PDFStream || !(value instanceof PDFDict)) return entry;
  // A graphics state, or a pattern that is only a colour change.
  return dictOf(ctx, value.get(N('SMask')))?.get(N('G'));
}

const ownResources = (ctx: PDFContext, holder: PDFDict | undefined): PDFDict | undefined => dictOf(ctx, holder?.get(N('Resources')));

/** Fonts whose letters are small drawings, which may use pictures. */
function drawnFonts(ctx: PDFContext, resources: PDFDict): PDFDict[] {
  const fonts = dictOf(ctx, resources.get(N('Font')))?.values() ?? [];
  return fonts.map((f) => dictOf(ctx, f)).filter((f) => f !== undefined && ctx.lookup(f.get(N('Subtype'))) === N('Type3')) as PDFDict[];
}

/** Every drawing that `resources` lists, and what those drawings list in turn. Stops early when `visit` returns true. */
function someDrawing(ctx: PDFContext, resources: (PDFDict | undefined)[], seen: Set<PDFDict>, visit: (drawing: PDFObject) => boolean): boolean {
  const stack = [...resources];
  while (stack.length > 0) {
    const from = stack.pop();
    if (!from || seen.has(from)) continue;
    seen.add(from);
    for (const key of LISTS) {
      for (const entry of dictOf(ctx, from.get(N(key)))?.values() ?? []) {
        const drawing = drawingOf(ctx, entry);
        if (!drawing) continue;
        if (visit(drawing)) return true;
        stack.push(ownResources(ctx, dictOf(ctx, drawing)));
      }
    }
    for (const font of drawnFonts(ctx, from)) stack.push(ownResources(ctx, font));
  }
  return false;
}

/** Adds the names written in drawing commands, such as /Im1. */
function addNames(bytes: Uint8Array, names: Set<string>): void {
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0x2f) continue;
    let name = '';
    // A name runs to the next white space or bracket. PDFName.of reads its #20 style escapes.
    for (i++; i < bytes.length && bytes[i]! > 0x20 && !'()<>[]{}/%'.includes(String.fromCharCode(bytes[i]!)); i++) name += String.fromCharCode(bytes[i]!);
    i--;
    names.add(PDFName.of(name).asString());
  }
}

/** How the annotations of a page look: the drawings of links, stamps and form fields. */
function looksOf(ctx: PDFContext, page: PDFDict): PDFStream[] {
  const out: PDFStream[] = [];
  const annots = ctx.lookup(page.get(N('Annots')));
  if (!(annots instanceof PDFArray)) return out;
  for (const entry of annots.asArray()) {
    const looks = dictOf(ctx, dictOf(ctx, entry)?.get(N('AP')));
    for (const look of looks?.values() ?? []) {
      const value = ctx.lookup(look);
      const states = value instanceof PDFDict ? value.values().map((v) => ctx.lookup(v)) : [value];
      for (const s of states) if (s instanceof PDFStream) out.push(s);
    }
  }
  return out;
}

const streamsIn = (ctx: PDFContext, obj: PDFObject | undefined): PDFStream[] => {
  const value = ctx.lookup(obj);
  const all = value instanceof PDFArray ? value.asArray().map((v) => ctx.lookup(v)) : value instanceof PDFDict ? value.values().map((v) => ctx.lookup(v)) : [value];
  return all.filter((v) => v instanceof PDFStream);
};

/**
 * Cuts the lists of pictures of one page to what the page draws, and the same for every drawing on it that brings a list
 * of its own. Only lists that hold something of a left-out page (`theirs`) are touched, since the page has to be read for it.
 */
function cutLists(ctx: PDFContext, page: PDFPage['node'], theirs: ReadonlySet<PDFObject>, setEntry: (dict: PDFDict, key: PDFName, value: PDFObject) => void): void {
  let left = LIMITS.contentBytes;
  const done = new Set<PDFDict>();
  const holdsTheirs = (resources: PDFDict | undefined) => someDrawing(ctx, [resources], new Set(), (d) => theirs.has(d));

  /** `streams` draw with the resources of `holder`: a page, a form, a pattern or a font. */
  const cut = (holder: PDFDict, resources: PDFDict | undefined, streams: readonly PDFStream[], depth: number): void => {
    if (!resources || done.has(holder)) return;
    done.add(holder);
    if (!holdsTheirs(resources)) return;
    if (depth > MAX_DRAWING_DEPTH) throw new ToolError('too-complex');
    const names = new Set<string>();
    const queue = [...streams];
    // A drawing without resources uses those of whatever it is drawn on; one with its own is cut by itself.
    const use = (drawing: PDFStream) => (ownResources(ctx, drawing.dict) ? cut(drawing.dict, ownResources(ctx, drawing.dict), [drawing], depth + 1) : queue.push(drawing));
    for (const font of drawnFonts(ctx, resources)) {
      const letters = streamsIn(ctx, font.get(N('CharProcs')));
      if (ownResources(ctx, font)) cut(font, ownResources(ctx, font), letters, depth + 1);
      else queue.push(...letters);
    }
    const lists = LISTS.flatMap((key) => dictOf(ctx, resources.get(N(key))) ?? []);
    const seen = new Set<PDFStream>();
    while (queue.length > 0) {
      const stream = queue.pop()!;
      if (seen.has(stream)) continue;
      seen.add(stream);
      const bytes = stream instanceof PDFRawStream ? readContent(stream, left) : stream.getContents();
      left -= bytes.length;
      addNames(bytes, names);
      for (const list of lists) {
        for (const [key, entry] of list.entries()) {
          if (!names.has(key.asString())) continue;
          const drawing = ctx.lookup(drawingOf(ctx, entry));
          if (drawing instanceof PDFStream && !seen.has(drawing) && ctx.lookup(drawing.dict.get(N('Subtype'))) !== N('Image')) use(drawing);
        }
      }
    }
    const out = resources.clone(ctx);
    for (const key of LISTS) {
      const list = dictOf(ctx, resources.get(N(key)));
      if (!list) continue;
      const kept = ctx.obj({}) as PDFDict;
      for (const [name, value] of list.entries()) if (names.has(name.asString())) kept.set(name, value);
      out.set(N(key), kept);
    }
    setEntry(holder, N('Resources'), out);
  };

  const looks = looksOf(ctx, page);
  const borrowers = looks.filter((l) => !ownResources(ctx, l.dict));
  for (const look of looks) cut(look.dict, ownResources(ctx, look.dict), [look], 0);
  cut(page, page.Resources(), [...streamsIn(ctx, page.get(N('Contents'))), ...borrowers], 0);
}

/**
 * Cuts the list of fields under one parent to those in `needed`. The buttons of one group can also have a list of saved
 * values in the same order (Opt), so that has to go along. Some buttons go by their number in that list: then the
 * places stay and only the values are blanked.
 */
function cutKids(ctx: PDFContext, field: PDFDict, needed: ReadonlySet<PDFObject>, setEntry: (dict: PDFDict, key: PDFName, value: PDFObject) => void): void {
  const kids = ctx.lookup(field.get(N('Kids')));
  if (!(kids instanceof PDFArray)) return;
  const all = kids.asArray();
  if (all.every((k) => needed.has(k))) return;
  setEntry(field, N('Kids'), ctx.obj(all.filter((k) => needed.has(k))));
  const values = ctx.lookup(field.get(N('Opt')));
  let kind: PDFObject | undefined;
  let up: PDFDict | undefined = field;
  for (let depth = 0; up && !kind && depth < MAX_FIELD_DEPTH; depth++) {
    kind = ctx.lookup(up.get(N('FT')));
    up = dictOf(ctx, up.get(N('Parent')));
  }
  if (kind !== N('Btn') || !(values instanceof PDFArray) || values.size() !== all.length) return;
  const numbered = all.some((kid, n) => needed.has(kid) && dictOf(ctx, dictOf(ctx, dictOf(ctx, kid)?.get(N('AP')))?.get(N('N')))?.has(N(String(n))));
  const kept = values.asArray().flatMap((value, n) => (needed.has(all[n]!) ? [value] : numbered ? [PDFString.of('')] : []));
  setEntry(field, N('Opt'), ctx.obj(kept));
}

/**
 * Readies an opened file so that copying the pages in `keep` (0-based) brings nothing of the other pages along.
 * Returns a function that undoes it. With every page kept there is nothing to do. Throws 'too-complex' when a page has
 * to be read for this and is too big to read.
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
    if (field) cutKids(ctx, field, needed, setEntry);
  }

  const theirs = new Set<PDFObject>();
  const others = pages.flatMap((page, n) => (kept.has(n) ? [] : [page.node.Resources(), ...looksOf(ctx, page.node).map((l) => ownResources(ctx, l.dict))]));
  someDrawing(ctx, others, new Set(), (drawing) => {
    theirs.add(drawing);
    return false;
  });
  if (theirs.size > 0) for (const n of kept) cutLists(ctx, pages[n]!.node, theirs, setEntry);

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
