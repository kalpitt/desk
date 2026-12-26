// Fill PDF form: real outcomes. Fields are found with their kinds, choices and pages; answers land in the fields as
// pdf.js reads them; locking puts the answers on the page and removes the fields; answers with ₹ are drawn and can be
// locked; Hindi words are kept for the viewer to draw, and locking those is refused plainly. Every test file is made up here (AGENTS.md rule 3).
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { fillForm as fillWith, listFields } from '../../src/tools/fill-pdf-form/form.ts';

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

describe('Fill PDF form', () => {
  it('saves answers into the fields, where any viewer reads them', async () => {
    const answers = { 'applicant.name': 'Asha Rao', notes: 'Line one\nLine two', agree: true, plan: 'Plus', city: 'Pune' };
    const r = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify(answers), false);
    expect([r.changed, r.viewerDrawn]).toEqual([5, 0]);
    expect(await values(r.bytes)).toMatchObject({ 'applicant.name': 'Asha Rao', notes: 'Line one\nLine two', agree: 'Yes', plan: 'Plus', city: ['Pune'] });
    // Still a form: the fields are there to change later.
    expect((await listFields({ name: 'filled.pdf', bytes: r.bytes })).length).toBe(5);
  });

  it('refuses to lock a form whose earlier Hindi answer has no look, so its letters are never lost', async () => {
    const saved = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ 'applicant.name': 'आशा राव' }), false);
    expect(await errorOf(fillForm({ name: 'saved.pdf', bytes: saved.bytes }, JSON.stringify({ notes: 'Hello' }), true))).toBe('cannot-flatten@0');
    const rupee = await fillForm({ name: 'form.pdf', bytes: await makeForm() }, JSON.stringify({ 'applicant.name': '₹500' }), false);
    const locked = await fillForm({ name: 'saved.pdf', bytes: rupee.bytes }, '', true);
    expect(await pageText(locked.bytes, 1)).toContain('₹');
  });
});
