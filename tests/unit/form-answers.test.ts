// Merge, Split and Organize PDF: answers that a form leaves for the viewer to draw must not vanish from the new file.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFDocument, PDFHexString, PDFName } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs } from '../../src/tools/merge-pdf/merge.ts';
import { organizePdf } from '../../src/tools/organize-pdf/organize.ts';
import { splitPdf } from '../../src/tools/split-pdf/split.ts';

const N = (s: string) => PDFName.of(s);

/** Two pages with one field each. With `drawn` false the answers have no drawing, as in Desk's own Hindi answers. */
async function makeForm(answers: [string, string], drawn = false): Promise<{ name: string; bytes: Uint8Array }> {
  const doc = await PDFDocument.create();
  const form = doc.getForm();
  for (const [n, answer] of answers.entries()) {
    const field = form.createTextField(`answer.${n + 1}`);
    field.addToPage(doc.addPage([400, 200]), { x: 50, y: 120, width: 250, height: 24 });
    field.acroField.dict.set(N('V'), PDFHexString.fromText(answer));
    if (!drawn) for (const w of field.acroField.getWidgets()) w.dict.delete(N('AP'));
  }
  if (!drawn) form.acroForm.dict.set(N('NeedAppearances'), doc.context.obj(true));
  return { name: 'form.pdf', bytes: await doc.save({ updateFieldAppearances: false }) };
}

/** What a viewer finds: whether it is told to draw the answers, and every field's name and answer. */
async function read(bytes: Uint8Array) {
  const form = (await PDFDocument.load(bytes)).getForm();
  return {
    told: String(form.acroForm.dict.get(N('NeedAppearances'))),
    fields: Object.fromEntries(form.getFields().map((f) => [f.getName(), form.getTextField(f.getName()).getText()])),
  };
}

describe('answers the viewer draws', () => {
  it('stay in a merged file, and two files with the same field names keep their own answers', async () => {
    const files = [await makeForm(['आशा राव', '₹500']), await makeForm(['Ravi', '₹900'])];
    expect(await read(await mergePdfs(files, { fileBookmarks: false }))).toEqual({
      told: 'true',
      fields: { 'answer.1': 'आशा राव', 'answer.2': '₹500', 'answer 2.1': 'Ravi', 'answer 2.2': '₹900' },
    });
  });

  it('stay with their page after Split PDF and Organize PDF pages, without the answers of pages left out', async () => {
    const file = await makeForm(['आशा राव', '₹500']);
    const parts = await splitPdf(file, 0, { mode: 'every', size: 1 });
    expect(await read(parts[0]!.bytes)).toEqual({ told: 'true', fields: { 'answer.1': 'आशा राव' } });
    expect(await read(parts[1]!.bytes)).toEqual({ told: 'true', fields: { 'answer.2': '₹500' } });
    expect(await read((await organizePdf(file, '2')).bytes)).toEqual({ told: 'true', fields: { 'answer.2': '₹500' } });
  });

  it('a digital signature, which covers the original file only, is not carried over', async () => {
    const doc = await PDFDocument.load((await makeForm(['Asha', 'Ravi'])).bytes);
    const signature = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFHexString.fromText('sign'), Rect: [0, 0, 9, 9], V: { Type: 'Sig', ByteRange: [0, 1, 2, 3] } }));
    doc.getPage(0).node.addAnnot(signature);
    doc.getForm().acroForm.addField(signature);
    const bytes = await doc.save({ updateFieldAppearances: false, useObjectStreams: false });
    const out = await mergePdfs([{ name: 'signed.pdf', bytes }], { fileBookmarks: false });
    expect(Object.keys((await read(out)).fields)).toEqual(['answer.1', 'answer.2']);
    expect(Buffer.from(await (await PDFDocument.load(out)).save({ useObjectStreams: false })).includes('ByteRange')).toBe(false);
  });

  it('a form whose answers are drawn is copied as before', async () => {
    const out = await PDFDocument.load(await mergePdfs([await makeForm(['Asha', 'Ravi'], true)], { fileBookmarks: false }));
    expect(out.catalog.has(N('AcroForm'))).toBe(false);
  });
});
