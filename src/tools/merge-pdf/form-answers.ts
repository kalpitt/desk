// Keeps answers typed into a form from vanishing. A file lists its form fields once for the whole file, not on the pages,
// and some viewers (the one in Chrome) show no field that is not on that list, filled in or not. So the fields on copied
// pages are listed in the new file too. Most forms save a drawing of each answer. Some save only the answer and tell the
// viewer to draw it (NeedAppearances), as Desk's own Fill PDF form does for Hindi: that note and the fonts go along.
import { PDFArray, PDFBool, PDFDict, PDFDocument, PDFHexString, PDFName, PDFObjectCopier, PDFRef, PDFString, type PDFObject } from '@cantoo/pdf-lib';

const N = (s: string) => PDFName.of(s);
/** Parent fields above one form field; a real form has two or three. Guards against a loop. */
const MAX_DEPTH = 32;

const nameOf = (field: PDFDict): string => {
  const t = field.lookup(N('T'));
  return t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : '';
};

/** After copying pages of `doc` into `out`, where they start at page `first`: lists their form fields, with their fonts and styles. */
export function carryForm(out: PDFDocument, doc: PDFDocument, first: number): void {
  const form = doc.context.lookup(doc.catalog.get(N('AcroForm')));
  if (!(form instanceof PDFDict)) return;
  const to = out.context;

  let undrawn = form.lookup(N('NeedAppearances')) === PDFBool.True;
  const tops = new Set<PDFRef>();
  for (const page of out.getPages().slice(first)) {
    const annots = to.lookup(page.node.get(N('Annots')));
    if (!(annots instanceof PDFArray)) continue;
    for (const ref of annots.asArray()) {
      const widget = to.lookup(ref);
      if (!(ref instanceof PDFRef) || !(widget instanceof PDFDict) || widget.lookup(N('Subtype')) !== N('Widget')) continue;
      let top: PDFRef = ref;
      let kind = widget.lookup(N('FT'));
      let answered = widget.has(N('V'));
      for (let depth = 0; depth < MAX_DEPTH; depth++) {
        const parent: PDFObject | undefined = (to.lookup(top) as PDFDict).get(N('Parent'));
        if (!(parent instanceof PDFRef) || !(to.lookup(parent) instanceof PDFDict)) break;
        top = parent;
        kind ??= to.lookup(parent, PDFDict).lookup(N('FT'));
        answered ||= to.lookup(parent, PDFDict).has(N('V'));
      }
      if (kind === N('Sig')) {
        // A digital signature covers the original file only; in a new file it would show as broken.
        for (let field: PDFDict | undefined = widget, depth = 0; field && depth < MAX_DEPTH; depth++) {
          const signature = field.get(N('V'));
          if (signature instanceof PDFRef) to.delete(signature);
          field.delete(N('V'));
          const up: PDFObject | undefined = field.lookup(N('Parent'));
          field = up instanceof PDFDict ? up : undefined;
        }
        continue;
      }
      if (answered && !widget.has(N('AP'))) undrawn = true;
      tops.add(top);
    }
  }
  if (tops.size === 0) return;

  let target = to.lookup(out.catalog.get(N('AcroForm')));
  if (!(target instanceof PDFDict)) {
    target = to.obj({ Fields: [], DR: { Font: {} } });
    out.catalog.set(N('AcroForm'), to.register(target));
  }
  const all = target as PDFDict;
  if (undrawn) all.set(N('NeedAppearances'), PDFBool.True);
  const fields = all.lookup(N('Fields'), PDFArray);
  // Two merged files can both have a field called "name". Fields with one name share one answer, so the later file's is
  // renamed. Inside one file such fields are meant to share it, and go on doing so.
  const before = new Set(fields.asArray().map((f) => nameOf(to.lookup(f, PDFDict))));
  const own = new Set([...tops].map((ref) => nameOf(to.lookup(ref, PDFDict))));
  const names = new Map<string, string>();
  for (const name of own) {
    let as = name;
    for (let n = 2; before.has(as) || (as !== name && own.has(as)); n++) as = `${name} ${n}`;
    names.set(name, as);
  }
  for (const ref of tops) {
    const field = to.lookup(ref, PDFDict);
    const name = nameOf(field);
    if (names.get(name) !== name) field.set(N('T'), PDFHexString.fromText(names.get(name)!));
    fields.push(ref);
  }

  const copier = PDFObjectCopier.for(doc.context, to);
  const resources = doc.context.lookup(form.get(N('DR')));
  const fonts = resources instanceof PDFDict ? doc.context.lookup(resources.get(N('Font'))) : undefined;
  const known = all.lookup(N('DR'), PDFDict).lookup(N('Font'), PDFDict);
  // Two merged files can both call a font "F1" and mean different ones, so a later one gets a new name.
  const renamed = new Map<PDFName, PDFName>();
  const common = doc.context.lookup(form.get(N('DA')));
  /** Left, centred or right. */
  const side = doc.context.lookup(form.get(N('Q')));
  const used = new Set([...namesIn(common), ...[...tops].flatMap((ref) => [...stylesUnder(to.lookup(ref, PDFDict))].flatMap((f) => namesIn(f.lookup(N('DA')))))]);
  if (fonts instanceof PDFDict) {
    for (const [name, font] of fonts.entries()) {
      if (!used.has(name)) continue;
      let as = name;
      for (let n = 2; known.has(as); n++) as = N(`${name.decodeText()}-${n}`);
      if (as !== name) renamed.set(name, as);
      known.set(as, copier.copy(font));
    }
  }
  // The style a form gives to all its fields holds for that file only: written on the fields that have none of their own.
  for (const ref of tops) {
    const top = to.lookup(ref, PDFDict);
    if (common && !top.has(N('DA'))) top.set(N('DA'), common.clone(to));
    if (side && !top.has(N('Q'))) top.set(N('Q'), side.clone(to));
    if (renamed.size > 0) for (const field of stylesUnder(top)) renameFonts(field, renamed);
  }
}

const NAME = /\/([^\s()<>[\]{}/%]+)/g;

const styleText = (style: PDFObject | undefined): string => (style instanceof PDFString ? style.asString() : style instanceof PDFHexString ? style.decodeText() : '');

/** The font names in a style (DA) such as "/F1 12 Tf 0 g". */
const namesIn = (style: PDFObject | undefined): PDFName[] => [...styleText(style).matchAll(NAME)].map((m) => N(m[1]!));

/** A field and the fields under it that have a style of their own. */
function* stylesUnder(field: PDFDict, seen = new Set<PDFDict>()): Generator<PDFDict> {
  // A hostile field can list itself among the fields under it.
  if (seen.has(field)) return;
  seen.add(field);
  if (field.has(N('DA'))) yield field;
  const kids = field.lookup(N('Kids'));
  if (!(kids instanceof PDFArray)) return;
  for (const kid of kids.asArray()) {
    const under = field.context.lookup(kid);
    if (under instanceof PDFDict) yield* stylesUnder(under, seen);
  }
}

function renameFonts(field: PDFDict, renamed: ReadonlyMap<PDFName, PDFName>): void {
  field.set(N('DA'), PDFString.of(styleText(field.lookup(N('DA'))).replace(NAME, (all, name: string) => renamed.get(N(name))?.asString() ?? all)));
}
