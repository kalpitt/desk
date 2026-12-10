// Fill PDF form: reads the real fillable fields of a PDF (AcroForm), sets the values typed on the page, and can
// flatten the form so the answers become part of the page. Field looks are redrawn with Helvetica; a value that
// font cannot write (Hindi, ₹) is left for the PDF viewer to draw in its own font instead.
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
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';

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

/** The fields a person can fill in: text boxes, ticks, radio groups, dropdowns and lists. Buttons and signature fields are left out. */
export async function listFields(file: MergeInput): Promise<FormField[]> {
  const doc = await openPdf(file, 0);
  const out: FormField[] = [];
  for (const f of fieldsOf(doc).slice(0, FORM_LIMITS.fields)) {
    let field: FormField | null = null;
    const name = f.getName();
    const label = tooltip(f) ?? name;
    if (f instanceof PDFTextField) field = { name, label, kind: 'text', value: f.getText() ?? '' };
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
  /** Fields whose look is left for the viewer to draw, because Helvetica cannot write their text. */
  viewerDrawn: number;
}

/** Remove a field's saved looks, so viewers must draw it from its value. */
function dropLooks(f: PDFField): void {
  for (const w of f.acroField.getWidgets()) w.dict.delete(PDFName.of('AP'));
}

export async function fillForm(file: MergeInput, json: string, flatten: boolean): Promise<Filled> {
  const values = parseValues(json);
  const doc = await openPdf(file, 0);
  const all = fieldsOf(doc);
  if (all.length === 0) throw new ToolError('no-fields', 0);
  const byName = new Map(all.map((f) => [f.getName(), f]));
  let font: PDFFont | null = null;
  const helvetica = async () => (font ??= await doc.embedFont(StandardFonts.Helvetica));
  let charset: Set<number> | null = null;
  /** Helvetica (WinAnsi) can write every character of this text. pdf-lib would quietly drop the others. */
  const writable = async (t: string) => {
    charset ??= new Set((await helvetica()).getCharacterSet());
    return [...t].every((c) => c === '\n' || c === '\r' || charset!.has(c.codePointAt(0)!));
  };
  let changed = 0;
  const viewerDrawn: PDFField[] = [];
  for (const [name, v] of values) {
    const f = byName.get(name);
    if (!f || f.isReadOnly()) continue;
    if (f instanceof PDFTextField && typeof v === 'string') {
      const max = f.getMaxLength();
      const t = max !== undefined ? [...v].slice(0, max).join('') : v;
      f.setText(t);
      if (!(await writable(t))) viewerDrawn.push(f);
      else {
        try {
          f.defaultUpdateAppearances(await helvetica());
        } catch {
          viewerDrawn.push(f);
        }
      }
    } else if (f instanceof PDFCheckBox && typeof v === 'boolean') {
      if (v) f.check();
      else f.uncheck();
    } else if ((f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList) && typeof v === 'string') {
      if (v === '') f.clear();
      else if (f.getOptions().includes(v)) f.select(v);
      else continue;
      if (!(f instanceof PDFRadioGroup) && !(await writable(v))) viewerDrawn.push(f);
      else if (!(f instanceof PDFRadioGroup)) {
        try {
          f.defaultUpdateAppearances(await helvetica());
        } catch {
          viewerDrawn.push(f);
        }
      }
    } else continue;
    changed++;
  }
  if (viewerDrawn.length > 0) {
    // Helvetica cannot write this text, so the field keeps its value and the viewer draws it in its own font.
    if (flatten) throw new ToolError('cannot-flatten', 0);
    for (const f of viewerDrawn) dropLooks(f);
    doc.getForm().acroForm.dict.set(PDFName.of('NeedAppearances'), doc.context.obj(true));
  }
  if (flatten) {
    try {
      // Fields that were not touched still need a look before they become part of the page.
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
