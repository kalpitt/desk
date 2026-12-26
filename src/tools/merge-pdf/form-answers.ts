// Keeps answers typed into a form from vanishing. Most forms save a drawing of each answer with its field, and copied
// pages show that. Some save only the answer and tell the viewer to draw it (NeedAppearances): forms filled by other
// programs, and Hindi answers from Desk's own Fill PDF form. That note and the fonts are kept once for the whole file,
// not on the pages, so for these files the fields are listed in the new file too.
import { PDFArray, PDFBool, PDFDict, PDFDocument, PDFHexString, PDFName, PDFObjectCopier, PDFRef, PDFString, type PDFObject } from '@cantoo/pdf-lib';

const N = (s: string) => PDFName.of(s);
/** Parent fields above one form field; a real form has two or three. Guards against a loop. */
const MAX_DEPTH = 32;

const nameOf = (field: PDFDict): string => {
  const t = field.lookup(N('T'));
  return t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : '';
};

/** After copying pages of `doc` into `out`, where they start at page `first`: lists their fields when a viewer has to draw them. */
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
        widget.delete(N('V'));
        continue;
      }
      if (answered && !widget.has(N('AP'))) undrawn = true;
      tops.add(top);
    }
  }
  if (!undrawn || tops.size === 0) return;

  let target = to.lookup(out.catalog.get(N('AcroForm')));
  if (!(target instanceof PDFDict)) {
    target = to.obj({ Fields: [], NeedAppearances: true, DR: { Font: {} } });
    out.catalog.set(N('AcroForm'), to.register(target));
  }
  const all = target as PDFDict;
  const fields = all.lookup(N('Fields'), PDFArray);
  // Two merged files can both have a field called "name". Fields with one name share one answer, so the later is renamed.
  const taken = new Set(fields.asArray().map((f) => nameOf(to.lookup(f, PDFDict))));
  for (const ref of tops) {
    const field = to.lookup(ref, PDFDict);
    const name = nameOf(field);
    if (taken.has(name)) {
      let n = 2;
      while (taken.has(`${name} ${n}`)) n++;
      field.set(N('T'), PDFHexString.fromText(`${name} ${n}`));
    }
    taken.add(nameOf(field));
    fields.push(ref);
  }

  const copier = PDFObjectCopier.for(doc.context, to);
  const look = form.get(N('DA'));
  if (look && !all.has(N('DA'))) all.set(N('DA'), copier.copy(look));
  const resources = doc.context.lookup(form.get(N('DR')));
  const fonts = resources instanceof PDFDict ? doc.context.lookup(resources.get(N('Font'))) : undefined;
  const known = all.lookup(N('DR'), PDFDict).lookup(N('Font'), PDFDict);
  if (fonts instanceof PDFDict) for (const [name, font] of fonts.entries()) if (!known.has(name)) known.set(name, copier.copy(font));
}
