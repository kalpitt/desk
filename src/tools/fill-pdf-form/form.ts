// Fill PDF form: reads the real fillable fields of a PDF (AcroForm), sets the values typed on the page, and can
// flatten the form so the answers become part of the page. Field looks are redrawn with Helvetica, or with the site's
// own two fonts when an answer has ₹ or Hindi digits (looks.ts). Hindi words, which no font here can join up, are left
// for the PDF viewer to draw in its own font instead.
import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  StandardFonts,
  type PDFField,
  type PDFFont,
} from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { FORM_LIMITS } from '../../shell/formfields.ts';
import type { FormField } from '../../shell/types.ts';
import type { FontFiles } from '../add-page-numbers/numbers.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { DeskLooks, isTextual, keepingItsFont, type TextualField } from './looks.ts';

function fieldsOf(doc: PDFDocument): PDFField[] {
  try {
    return doc.getForm().getFields();
  } catch {
    throw new ToolError('damaged', 0);
  }
}

/** The page (from 1) of a field's first widget, when it can be found. */
function pageOf(doc: PDFDocument, f: PDFField): number | undefined {
  const widget = f.acroField.getWidgets()[0];
  const p = widget?.P();
  if (!p) return undefined;
  const i = doc.getPages().findIndex((page) => page.ref === p);
  return i >= 0 ? i + 1 : undefined;
}

function tooltip(f: PDFField): string | undefined {
  const tu = f.acroField.dict.lookup(PDFName.of('TU'));
  return tu instanceof PDFString || tu instanceof PDFHexString ? tu.decodeText().trim() || undefined : undefined;
}

/**
 * The text of a text field. pdf-lib refuses to read rich text with no plain copy. Such a field is shown as empty, and it
 * is not changed unless the person types in it, since only changed fields are sent back.
 */
function textOf(f: PDFTextField): string {
  try {
    return f.getText() ?? '';
  } catch {
    return '';
  }
}

/** The fields a person can fill in: text boxes, ticks, radio groups, dropdowns and lists. Buttons and signature fields are left out. */
export async function listFields(file: MergeInput): Promise<FormField[]> {
  const doc = await openPdf(file, 0);
  const out: FormField[] = [];
  for (const f of fieldsOf(doc).slice(0, FORM_LIMITS.fields)) {
    let field: FormField | null = null;
    const name = f.getName();
    const label = tooltip(f) ?? name;
    if (f instanceof PDFTextField) field = { name, label, kind: 'text', value: textOf(f) };
    else if (f instanceof PDFCheckBox) field = { name, label, kind: 'checkbox', value: f.isChecked() };
    else if (f instanceof PDFRadioGroup) field = { name, label, kind: 'radio', value: f.getSelected() ?? '', options: f.getOptions() };
    else if (f instanceof PDFDropdown) field = { name, label, kind: 'dropdown', value: f.getSelected()[0] ?? '', options: f.getOptions() };
    else if (f instanceof PDFOptionList) field = { name, label, kind: 'list', value: f.getSelected()[0] ?? '', options: f.getOptions() };
    if (!field) continue;
    if (f instanceof PDFTextField) {
      if (f.isMultiline()) field.multiline = true;
      const max = f.getMaxLength();
      if (max !== undefined) field.maxLength = max;
    }
    if (f.isReadOnly()) field.readOnly = true;
    const page = pageOf(doc, f);
    if (page !== undefined) field.page = page;
    out.push(field);
  }
  return out;
}

/** Reads the page's JSON of changed fields; anything that is not an object of strings and true/false is refused. */
export function parseValues(json: string): Map<string, string | boolean> {
  const out = new Map<string, string | boolean>();
  if (json === '') return out;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ToolError('failed');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ToolError('failed');
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string' || typeof v === 'boolean') out.set(k, v);
  return out;
}

export interface Filled {
  bytes: Uint8Array;
  /** Fields set. */
  changed: number;
  /** Fields whose look is left for the viewer to draw, because none of the fonts here can write their text. */
  viewerDrawn: number;
}

/** Remove a field's saved looks, so viewers must draw it from its value. */
function dropLooks(f: PDFField): void {
  for (const w of f.acroField.getWidgets()) w.dict.delete(PDFName.of('AP'));
}

/** The text a field shows. A list shows all its choices. */
function shownText(f: TextualField): string {
  if (f instanceof PDFTextField) return f.getText() ?? '';
  return f instanceof PDFOptionList ? f.getOptions().join('\n') : (f.getSelected()[0] ?? '');
}

export async function fillForm(file: MergeInput, json: string, flatten: boolean, fonts: () => Promise<FontFiles>): Promise<Filled> {
  const values = parseValues(json);
  const doc = await openPdf(file, 0);
  const all = fieldsOf(doc);
  if (all.length === 0) throw new ToolError('no-fields', 0);
  const byName = new Map(all.map((f) => [f.getName(), f]));
  let font: PDFFont | null = null;
  const helvetica = async () => (font ??= await doc.embedFont(StandardFonts.Helvetica));
  let charset: Set<number> | null = null;
  const looks = new DeskLooks(doc, fonts);
  /** Draws a field's text in a font that has every character of it. False when there is none, or the field is broken. */
  const draw = async (f: TextualField): Promise<boolean> => {
    let text: string;
    try {
      text = shownText(f);
    } catch {
      return false; // Rich text with no plain copy, which pdf-lib cannot read.
    }
    // Helvetica (WinAnsi) first. pdf-lib would quietly drop the characters it cannot write.
    charset ??= new Set((await helvetica()).getCharacterSet());
    const plain = [...text].every((c) => c === '\n' || c === '\r' || charset!.has(c.codePointAt(0)!));
    if (!plain) return looks.draw(f, text);
    const helv = await helvetica();
    return keepingItsFont(f, () => f.defaultUpdateAppearances(helv));
  };
  let changed = 0;
  const viewerDrawn: PDFField[] = [];
  for (const [name, v] of values) {
    const f = byName.get(name);
    if (!f || f.isReadOnly()) continue;
    if (f instanceof PDFTextField && typeof v === 'string') {
      const max = f.getMaxLength();
      f.setText(max !== undefined ? [...v].slice(0, max).join('') : v);
    } else if (f instanceof PDFCheckBox && typeof v === 'boolean') {
      if (v) f.check();
      else f.uncheck();
    } else if ((f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) && typeof v === 'string') {
      if (v === '') f.clear();
      else if (f.getOptions().includes(v)) f.select(v);
      else continue;
    } else continue;
    if (isTextual(f) && !(await draw(f))) viewerDrawn.push(f);
    changed++;
  }
  if (flatten) {
    // Fields that were not touched still need a look before they become part of the page. One saved without a look
    // (a Hindi answer from an earlier run) must stop the lock: drawn in Helvetica, its letters would be gone for good.
    for (const f of all) {
      if (!isTextual(f) || viewerDrawn.includes(f) || !f.needsAppearancesUpdate()) continue;
      // pdf-lib refuses to read a rich-text field with no value. An empty one is simply empty.
      if (f instanceof PDFTextField && !f.acroField.getValue() && !f.acroField.dict.has(PDFName.of('RV'))) f.disableRichFormatting();
      if (!(await draw(f))) viewerDrawn.push(f);
    }
  }
  if (viewerDrawn.length > 0) {
    // No font here can write this text, so the field keeps its value and the viewer draws it in its own font.
    if (flatten) throw new ToolError('cannot-flatten', 0);
    for (const f of viewerDrawn) dropLooks(f);
    doc.getForm().acroForm.dict.set(PDFName.of('NeedAppearances'), doc.context.obj(true));
  }
  if (flatten) {
    try {
      // Ticks and radio buttons.
      doc.getForm().updateFieldAppearances(await helvetica());
      doc.getForm().flatten();
    } catch {
      throw new ToolError('cannot-flatten', 0);
    }
  }
  const acro = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (flatten && acro) acro.set(PDFName.of('Fields'), doc.context.obj([]));
  return { bytes: await doc.save({ useObjectStreams: true, updateFieldAppearances: false }), changed, viewerDrawn: viewerDrawn.length };
}
