// Fill PDF form: real outcomes. Fields are found with their kinds, choices and pages; answers land in the fields as
// pdf.js reads them; locking puts the answers on the page and removes the fields; answers with ₹ are drawn and can be
// locked; Hindi words are kept for the viewer to draw, and locking those is refused plainly. Every test file is made up here (AGENTS.md rule 3).
import { readFile } from 'node:fs/promises';
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { cleanFields, formValue } from '../../src/shell/formfields.ts';
import { fillForm as fillWith, listFields, parseValues } from '../../src/tools/fill-pdf-form/form.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

// The two fonts the worker fetches from this site, read from disk.
const font = async (path: string) => new Uint8Array(await readFile(new URL(`../../node_modules/@fontsource/${path}`, import.meta.url)));
const fonts = async () => ({
  latin: await font('ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff'),
  devanagari: await font('noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff'),
});
const fillForm = (file: { name: string; bytes: Uint8Array }, json: string, flatten: boolean) => fillWith(file, json, flatten, fonts);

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

  it('draws ₹ and Hindi digits, in every kind of text field, and locks them as real text', async () => {
    const make = async () => {
      const doc = await PDFDocument.load(await makeForm());
      const page = doc.getPage(0);
      doc.getForm().getTextField('notes').setFontSize(12);
      const code = doc.getForm().createTextField('code');
      code.setMaxLength(6);
      code.enableCombing();
      code.addToPage(page, { x: 50, y: 150, width: 120, height: 24 });
      const fee = doc.getForm().createDropdown('fee');
      fee.addOptions(['Free', '₹250 a month']);
      fee.addToPage(page, { x: 50, y: 100, width: 150, height: 24 });
      return { name: 'form.pdf', bytes: await doc.save() };
    };
    const answers = { 'applicant.name': 'Asha Rao, ₹1,00,000.50', notes: 'Rent ₹५०० a month\nPaid – café', code: '₹12345', fee: '₹250 a month' };
    const open = await fillForm(await make(), JSON.stringify(answers), false);
    expect([open.changed, open.viewerDrawn]).toEqual([4, 0]);
    expect(await values(open.bytes)).toMatchObject({ ...answers, fee: ['₹250 a month'] });
    // The field keeps the form's own font for later edits.
    const da = (await PDFDocument.load(open.bytes)).getForm().getTextField('applicant.name').acroField.getDefaultAppearance();
    expect(da).toBe((await PDFDocument.load((await make()).bytes)).getForm().getTextField('applicant.name').acroField.getDefaultAppearance());

    const locked = await fillForm(await make(), JSON.stringify(answers), true);
    expect(await values(locked.bytes)).toEqual({});
    const one = await pageText(locked.bytes, 1);
    const squeeze = (t: string) => t.replace(/\s/g, '');
    expect(squeeze(one)).toContain('AshaRao,₹1,00,000.50');
    expect(squeeze(one)).toContain('₹12345');
    expect(squeeze(one)).toContain('₹250amonth');
    expect(squeeze(await pageText(locked.bytes, 2))).toContain('Rent₹५००amonthPaid–café');
  });

  it('a field that fits its text to the box still does when it is filled a second time', async () => {
    const doc = await PDFDocument.load(await makeForm());
    const auto = doc.getForm().getTextField('applicant.name');
    auto.acroField.setDefaultAppearance('/Helv 0 Tf 0 g');
    for (const w of auto.acroField.getWidgets()) w.dict.delete(PDFName.of('DA'));
    const first = await fillForm({ name: 'form.pdf', bytes: await doc.save({ updateFieldAppearances: false }) }, JSON.stringify({ 'applicant.name': 'Asha' }), false);
    const long = 'Asha Rao, daughter of Ramesh Rao, resident of Bengaluru since 1998';
    const second = await fillForm({ name: 'form.pdf', bytes: first.bytes }, JSON.stringify({ 'applicant.name': long }), true);
    const page = await (await open(second.bytes)).getPage(1);
    const item = (await page.getTextContent()).items.find((i) => 'str' in i && i.str === long) as { width: number } | undefined;
    // The box is 250 wide.
    expect(item?.width).toBeLessThan(250);
  });

  it('refuses to lock a form whose earlier Hindi answer has no look, so its letters are never lost', async () => {
    const saved = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ 'applicant.name': 'आशा राव' }), false);
    expect(await errorOf(fillForm({ name: 'saved.pdf', bytes: saved.bytes }, JSON.stringify({ notes: 'Hello' }), true))).toBe('cannot-flatten@0');
    const rupee = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ 'applicant.name': '₹500' }), false);
    const locked = await fillForm({ name: 'saved.pdf', bytes: rupee.bytes }, '', true);
    expect(await pageText(locked.bytes, 1)).toContain('₹');
  });

  it('locks a form with an empty rich-text field, and refuses plainly when such a field has text Desk cannot read', async () => {
    const make = async (rich?: string) => {
      const doc = await PDFDocument.load(await makeForm());
      const f = doc.getForm().createTextField('remarks');
      f.addToPage(doc.getPage(0), { x: 50, y: 150, width: 150, height: 24 });
      f.enableRichFormatting();
      if (rich) f.acroField.dict.set(PDFName.of('RV'), PDFString.of(rich));
      for (const w of f.acroField.getWidgets()) w.dict.delete(PDFName.of('AP'));
      return { name: 'form.pdf', bytes: await doc.save({ updateFieldAppearances: false }) };
    };
    const answers = JSON.stringify({ 'applicant.name': 'Asha Rao' });
    for (const rich of [undefined, '<body><p>Paid</p></body>']) {
      expect((await listFields(await make(rich))).find((f) => f.name === 'remarks')).toMatchObject({ kind: 'text', value: '' });
    }
    const locked = await fillForm(await make(), answers, true);
    expect(await values(locked.bytes)).toEqual({});
    expect(await pageText(locked.bytes, 1)).toContain('Asha Rao');
    expect(await errorOf(fillForm(await make('<body><p>Paid</p></body>'), answers, true))).toBe('cannot-flatten@0');
  });

  it('keeps Hindi answers for the viewer to draw, and refuses to lock them', async () => {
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

describe('Fill PDF form: forms made by other programs', () => {
  /** Widgets that do not name their page, a dropdown that shows names but saves codes, and a hidden field with an answer. */
  async function makeOtherForm(): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    doc.addPage([400, 500]);
    const page = doc.addPage([400, 500]);
    const form = doc.getForm();
    const state = form.createDropdown('state');
    state.addToPage(page, { x: 50, y: 400, width: 150, height: 24 });
    const pair = (code: string, name: string) => ({ value: PDFString.of(code), display: PDFString.of(name) });
    state.acroField.setOptions([pair('KA', 'Karnataka'), pair('MP', 'Madhya Pradesh')]);
    state.acroField.dict.set(PDFName.of('V'), PDFString.of('MP'));
    const hidden = form.createTextField('internal');
    hidden.setText('HIDDEN NOTE');
    hidden.addToPage(page, { x: 50, y: 300, width: 250, height: 24 });
    hidden.acroField.getWidgets()[0]!.setFlags(2);
    form.createTextField('name').addToPage(page, { x: 50, y: 200, width: 250, height: 24 });
    state.acroField.getWidgets()[0]!.dict.delete(PDFName.of('AP'));
    for (const f of form.getFields()) for (const w of f.acroField.getWidgets()) w.dict.delete(PDFName.of('P'));
    return doc.save({ updateFieldAppearances: false });
  }

  it('shows the name of a choice, saves its code, and draws the name', async () => {
    const bytes = await makeOtherForm();
    expect((await listFields({ name: 'f.pdf', bytes })).find((f) => f.name === 'state')).toMatchObject({ value: 'Madhya Pradesh', options: ['Karnataka', 'Madhya Pradesh'], page: 2 });
    const filled = await fillForm({ name: 'f.pdf', bytes }, '{"state":"Karnataka"}', false);
    const field = (await PDFDocument.load(filled.bytes)).getForm().getDropdown('state').acroField;
    expect(field.getValues().map((v) => v.decodeText())).toEqual(['KA']);
    const locked = await fillForm({ name: 'f.pdf', bytes }, '{"state":"Karnataka"}', true);
    expect(await pageText(locked.bytes, 2)).toContain('Karnataka');
  });

  it('locking keeps a hidden answer hidden, and a dropdown nobody touched shows its name', async () => {
    const locked = await fillForm({ name: 'f.pdf', bytes: await makeOtherForm() }, '{"name":"Asha"}', true);
    const text = await pageText(locked.bytes, 2);
    expect(text).toContain('Asha');
    expect(text).toContain('Madhya Pradesh');
    expect(text).not.toContain('HIDDEN');
  });

  it('locking keeps hidden ticks and radio buttons hidden too, but not an answer meant for paper', async () => {
    const HIDDEN = 2;
    const PAPER_ONLY = 4 | 32;
    /** How many drawings of answers the locked page places, and its text. */
    const lock = async (flags: number) => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([400, 500]);
      const form = doc.getForm();
      form.createTextField('name').addToPage(page, { x: 50, y: 400, width: 250, height: 24 });
      const tick = form.createCheckBox('internal');
      tick.addToPage(page, { x: 50, y: 300, width: 20, height: 20 });
      tick.check();
      const radio = form.createRadioGroup('grade');
      radio.addOptionToPage('A', page, { x: 50, y: 250, width: 20, height: 20 });
      radio.select('A');
      const note = form.createTextField('note');
      note.setText('SECRET');
      note.addToPage(page, { x: 50, y: 200, width: 250, height: 24 });
      for (const f of [tick, radio, note]) for (const w of f.acroField.getWidgets()) w.setFlags(flags);
      const locked = await fillForm({ name: 'f.pdf', bytes: await doc.save() }, '{"name":"Asha"}', true);
      const out = await PDFDocument.load(locked.bytes);
      const looks = out.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).values();
      const drawn = looks.map((l) => out.context.lookup(l)).filter((l) => l instanceof PDFRawStream && decodePDFRawStream(l).decode().length > 0);
      return { drawn: drawn.length, text: await pageText(locked.bytes, 1) };
    };
    const shown = await lock(PAPER_ONLY);
    expect(shown.drawn).toBe(4);
    expect(shown.text).toContain('SECRET');
    const hidden = await lock(HIDDEN);
    expect(hidden.drawn).toBe(1);
    expect(hidden.text).toContain('Asha');
    expect(hidden.text).not.toContain('SECRET');
  });
});
