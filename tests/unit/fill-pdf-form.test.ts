// Fill PDF form: real outcomes. Fields are found with their kinds, choices and pages; answers land in the fields as
// pdf.js reads them; locking puts the answers on the page and removes the fields; Hindi and ₹ answers are kept for the
// viewer to draw, and locking those is refused plainly. Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { cleanFields, formValue } from '../../src/shell/formfields.ts';
import { fillForm, listFields, parseValues } from '../../src/tools/fill-pdf-form/form.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const p1 = doc.addPage([400, 500]);
  const p2 = doc.addPage([400, 500]);
  const form = doc.getForm();
  const name = form.createTextField('applicant.name');
  name.addToPage(p1, { x: 50, y: 400, width: 250, height: 24 });
  name.acroField.dict.set(PDFName.of('TU'), PDFString.of('Full name'));
  form.createTextField('notes').addToPage(p2, { x: 50, y: 300, width: 250, height: 80 });
  form.getTextField('notes').enableMultiline();
  form.createCheckBox('agree').addToPage(p2, { x: 50, y: 200, width: 16, height: 16 });
  const radio = form.createRadioGroup('plan');
  radio.addOptionToPage('Basic', p1, { x: 50, y: 300, width: 16, height: 16 });
  radio.addOptionToPage('Plus', p1, { x: 100, y: 300, width: 16, height: 16 });
  const city = form.createDropdown('city');
  city.addOptions(['Bengaluru', 'Pune', 'Delhi']);
  city.addToPage(p1, { x: 50, y: 200, width: 150, height: 24 });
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

/** Field values as pdf.js reads them from the form's widgets. */
async function values(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const doc = await open(bytes);
  const out: Record<string, unknown> = {};
  for (let i = 1; i <= doc.numPages; i++) {
    for (const a of (await (await doc.getPage(i)).getAnnotations()) as { fieldName?: string; fieldValue?: unknown }[]) {
      if (a.fieldName && !(a.fieldName in out)) out[a.fieldName] = a.fieldValue;
    }
  }
  return out;
}

async function pageText(bytes: Uint8Array, n: number): Promise<string> {
  const page = await (await open(bytes)).getPage(n);
  return (await page.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join(' ');
}

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('reading a form', () => {
  it('finds every fillable field with its kind, label, choices and page', async () => {
    const fields = await listFields({ name: 'form.pdf', bytes: await makeForm() });
    expect(fields).toEqual([
      { name: 'applicant.name', label: 'Full name', kind: 'text', value: '', page: 1 },
      { name: 'notes', label: 'notes', kind: 'text', value: '', multiline: true, page: 2 },
      { name: 'agree', label: 'agree', kind: 'checkbox', value: false, page: 2 },
      { name: 'plan', label: 'plan', kind: 'radio', value: '', options: ['Basic', 'Plus'], page: 1 },
      { name: 'city', label: 'city', kind: 'dropdown', value: '', options: ['Bengaluru', 'Pune', 'Delhi'], page: 1 },
    ]);
  });

  it('the page keeps only well-formed fields, and sends only what changed', () => {
    expect(cleanFields([{ name: 'a', kind: 'text', value: 'x' }, { name: 'a', kind: 'text' }, { kind: 'text' }, { name: 'b', kind: 'button' }, 'junk'])).toEqual([{ name: 'a', label: 'a', kind: 'text', value: 'x' }]);
    const fields = cleanFields([{ name: 'a', kind: 'text', value: 'x' }, { name: 'b', kind: 'checkbox', value: false }, { name: 'c', kind: 'text', value: '', readOnly: true }]);
    expect(formValue(fields, new Map<string, string | boolean>([['a', 'x'], ['b', true], ['c', 'no']]))).toBe('{"b":true}');
    expect(formValue(fields, new Map())).toBe('');
    expect(() => parseValues('[1]')).toThrow(ToolError);
    expect(parseValues('{"a":"x","b":true,"c":3}')).toEqual(new Map<string, string | boolean>([['a', 'x'], ['b', true]]));
  });
});

describe('Fill PDF form', () => {
  it('saves answers into the fields, where any viewer reads them', async () => {
    const answers = { 'applicant.name': 'Asha Rao', notes: 'Line one\nLine two', agree: true, plan: 'Plus', city: 'Pune' };
    const r = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify(answers), false);
    expect([r.changed, r.viewerDrawn]).toEqual([5, 0]);
    expect(await values(r.bytes)).toMatchObject({ 'applicant.name': 'Asha Rao', notes: 'Line one\nLine two', agree: 'Yes', plan: 'Plus', city: ['Pune'] });
    // Still a form: the fields are there to change later.
    expect((await listFields({ name: 'filled.pdf', bytes: r.bytes })).length).toBe(5);
  });

  it('locking draws the answers on the page and removes the fields', async () => {
    const r = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ 'applicant.name': 'Asha Rao', city: 'Delhi' }), true);
    expect(await pageText(r.bytes, 1)).toContain('Asha Rao');
    expect(await pageText(r.bytes, 1)).toContain('Delhi');
    expect(await values(r.bytes)).toEqual({});
  });

  it('keeps Hindi and ₹ answers for the viewer to draw, and refuses to lock them', async () => {
    const answers = JSON.stringify({ 'applicant.name': 'आशा राव ₹500' });
    const r = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, answers, false);
    expect(r.viewerDrawn).toBe(1);
    expect(await values(r.bytes)).toMatchObject({ 'applicant.name': 'आशा राव ₹500' });
    const out = await PDFDocument.load(r.bytes);
    expect(String(out.getForm().acroForm.dict.get(PDFName.of('NeedAppearances')))).toBe('true');
    expect(await errorOf(fillForm({ name: 'form.pdf', bytes: await makeForm() }, answers, true))).toBe('cannot-flatten@0');
  });

  it('ignores answers for fields the form does not have, and choices it does not offer', async () => {
    const r = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ ghost: 'x', city: 'Mars' }), false);
    expect(r.changed).toBe(0);
  });

  it('a PDF without fields, a locked file and hostile files get codes, never a crash', async () => {
    const plain = await PDFDocument.create();
    plain.addPage();
    expect(await errorOf(fillForm({ name: 'plain.pdf', bytes: await plain.save() }, '', false))).toBe('no-fields@0');
    expect(await errorOf(fillForm({ name: 'locked.pdf', bytes: makeLockedPdf() }, '', false))).toBe('locked@0');
    for (const f of hostileFiles()) {
      // photo.png is a real PDF, but one with no form fields.
      expect(await errorOf(fillForm({ name: f.name, bytes: f.bytes }, '', false)), f.name).toBe(pdfToolOutcome(f.name, 0, 'no-fields@0'));
    }
  });
});
