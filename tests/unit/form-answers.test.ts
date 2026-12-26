// Merge, Split and Organize PDF: answers that a form leaves for the viewer to draw must not vanish from the new file.
// Every test file is made up here (AGENTS.md rule 3).
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from '@cantoo/pdf-lib';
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

  it('are drawn in the font and size of their own file, also when two files give one name to different fonts', async () => {
    /** One field without a style of its own, and one with. */
    const styled = async (font: string, size: number) => {
      const doc = await PDFDocument.load((await makeForm(['Asha', 'Ravi'])).bytes);
      const form = doc.getForm().acroForm;
      form.dict.set(N('DR'), doc.context.obj({ Font: { F1: { Type: 'Font', Subtype: 'Type1', BaseFont: font } } }));
      form.dict.set(N('DA'), PDFString.of(`/F1 ${size} Tf 0 g`));
      form.dict.set(N('Q'), doc.context.obj(size === 14 ? 2 : 1));
      const [one, two] = doc.getForm().getFields().map((f) => f.acroField.dict);
      one!.delete(N('DA'));
      for (const w of doc.getForm().getFields()[0]!.acroField.getWidgets()) w.dict.delete(N('DA'));
      two!.set(N('DA'), PDFString.of('0 g /F1 8 Tf'));
      return { name: 'form.pdf', bytes: await doc.save({ updateFieldAppearances: false }) };
    };
    const out = await PDFDocument.load(await mergePdfs([await styled('Courier', 11), await styled('Times-Roman', 14)], { fileBookmarks: false }));
    const fonts = out.getForm().acroForm.dict.lookup(N('DR'), PDFDict).lookup(N('Font'), PDFDict);
    const looks = out.getForm().getFields().map((f) => {
      const [, name, size] = /\/(\S+) (\d+) Tf/.exec(f.acroField.getDefaultAppearance() ?? f.acroField.getParent()?.getDefaultAppearance() ?? '')!;
      return `${fonts.lookup(N(name!), PDFDict).get(N('BaseFont'))} ${size}`;
    });
    // Centred in the first file, on the right in the second.
    const sides = out.catalog.lookup(N('AcroForm'), PDFDict).lookup(N('Fields'), PDFArray).asArray().map((f) => String(out.context.lookup(f, PDFDict).get(N('Q'))));
    expect(sides).toEqual(['1', '2']);
    expect(looks).toEqual(['/Courier 11', '/Courier 8', '/Times-Roman 14', '/Times-Roman 8']);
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
    const signature = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFHexString.fromText('sign'), Rect: [0, 0, 9, 9], V: doc.context.register(doc.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] })) }));
    doc.getPage(0).node.addAnnot(signature);
    doc.getForm().acroForm.addField(signature);
    const bytes = await doc.save({ updateFieldAppearances: false, useObjectStreams: false });
    const out = await mergePdfs([{ name: 'signed.pdf', bytes }], { fileBookmarks: false });
    expect(Object.keys((await read(out)).fields)).toEqual(['answer.1', 'answer.2']);
    expect(Buffer.from(await (await PDFDocument.load(out)).save({ useObjectStreams: false })).includes('ByteRange')).toBe(false);
  });

  it('fields of one file that share a name go on sharing their answer, and a loop of fields does not hang', async () => {
    const doc = await PDFDocument.load((await makeForm(['Asha', 'Asha'])).bytes);
    for (const f of doc.getForm().getFields()) {
      // Two fields called "name" at the top of the list, each listing itself twice among the fields under it.
      const ref = f.ref;
      f.acroField.dict.set(N('T'), PDFHexString.fromText('name'));
      f.acroField.dict.delete(N('Parent'));
      f.acroField.dict.set(N('DA'), PDFString.of('/F1 9 Tf'));
      f.acroField.dict.set(N('Kids'), doc.context.obj([ref, ref]));
    }
    const file = { name: 'loop.pdf', bytes: await doc.save({ updateFieldAppearances: false }) };
    const out = await PDFDocument.load(await mergePdfs([file, file], { fileBookmarks: false }));
    const fields = out.catalog.lookup(N('AcroForm'), PDFDict).lookup(N('Fields'), PDFArray);
    expect(fields.asArray().map((f) => out.context.lookup(f, PDFDict).lookup(N('T'), PDFHexString).decodeText())).toEqual(['name', 'name', 'name 2', 'name 2']);
  });

  it('a form whose answers are drawn keeps its list of fields too, since some viewers show no field without it', async () => {
    const file = await makeForm(['Asha', 'Ravi'], true);
    expect(await read(await mergePdfs([file], { fileBookmarks: false }))).toEqual({ told: 'undefined', fields: { 'answer.1': 'Asha', 'answer.2': 'Ravi' } });
    expect(await read((await splitPdf(file, 0, { mode: 'every', size: 1 }))[1]!.bytes)).toEqual({ told: 'undefined', fields: { 'answer.2': 'Ravi' } });
  });
});
