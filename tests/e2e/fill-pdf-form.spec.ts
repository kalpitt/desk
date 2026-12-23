import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expectClean, watch } from './helpers.ts';

// Fill PDF form in a real browser: the fields read from the file, answers typed into plain boxes, locking, and Hindi
// answers. The download is read back with pdf.js in Node. Every file is made up here (rule 3).

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function formPdf(name: string): Promise<Upload> {
  const doc = await PDFDocument.create();
  const p1 = doc.addPage([400, 500]);
  const form = doc.getForm();
  const full = form.createTextField('applicant.name');
  full.addToPage(p1, { x: 50, y: 400, width: 250, height: 24 });
  full.acroField.dict.set(PDFName.of('TU'), PDFString.of('Full name'));
  form.createCheckBox('agree').addToPage(p1, { x: 50, y: 350, width: 16, height: 16 });
  const plan = form.createRadioGroup('plan');
  plan.addOptionToPage('Basic', p1, { x: 50, y: 300, width: 16, height: 16 });
  plan.addOptionToPage('Plus', p1, { x: 100, y: 300, width: 16, height: 16 });
  const city = form.createDropdown('city');
  city.addOptions(['Bengaluru', 'Pune']);
  city.addToPage(p1, { x: 50, y: 250, width: 150, height: 24 });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.goto('/fill-pdf-form');
  await expect(page.locator('[data-tool-shell]')).toHaveAttribute('data-ready', 'true');
}

const fill = (page: Page) => page.getByRole('button', { name: 'Fill PDF' }).click();

async function download(page: Page, name: string): Promise<Uint8Array> {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('link', { name: `Download ${name}` }).click({ timeout: 30_000 })]);
  return new Uint8Array(await readFile((await d.path())!));
}

/** Field values from the widgets, and the page's own text. */
async function read(bytes: Uint8Array): Promise<{ fields: Record<string, unknown>; text: string }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const page = await (await task.promise).getPage(1);
    const fields: Record<string, unknown> = {};
    for (const a of (await page.getAnnotations()) as { fieldName?: string; fieldValue?: unknown }[]) if (a.fieldName && !(a.fieldName in fields)) fields[a.fieldName] = a.fieldValue;
    const text = (await page.getTextContent()).items.map((it) => ('str' in it ? it.str : '')).join(' ');
    return { fields, text };
  } finally {
    await task.destroy();
  }
}

test('fields from the file are filled in plain boxes and saved into the form', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await formPdf('आवेदन ₹.pdf')]);
  await expect(page.locator('[data-form-status]')).toHaveText('4 fields to fill in.', { timeout: 30_000 });
  await page.getByLabel('Full name (page 1)').fill('Asha Rao');
  await page.getByLabel('agree (page 1)').check();
  await page.getByLabel('plan (page 1)').selectOption('Plus');
  await page.getByLabel('city (page 1)').selectOption('Pune');
  await fill(page);
  await expect(page.locator('.stamp')).toHaveText('FILLED', { timeout: 30_000 });
  const got = await read(await download(page, 'आवेदन ₹-filled-by-desk.pdf'));
  expect(got.fields).toMatchObject({ 'applicant.name': 'Asha Rao', agree: 'Yes', plan: 'Plus', city: ['Pune'] });
  await expectClean(page, w);
});

test('a form with an empty rich-text field opens, and its answers can be locked', async ({ page }) => {
  const w = await watch(page);
  const base = await formPdf('rich.pdf');
  const doc = await PDFDocument.load(base.buffer);
  const remarks = doc.getForm().createTextField('remarks');
  remarks.addToPage(doc.getPage(0), { x: 50, y: 150, width: 250, height: 24 });
  remarks.enableRichFormatting();
  for (const widget of remarks.acroField.getWidgets()) widget.dict.delete(PDFName.of('AP'));
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([{ ...base, buffer: Buffer.from(await doc.save({ updateFieldAppearances: false })) }]);
  await expect(page.locator('[data-form-status]')).toHaveText('5 fields to fill in.', { timeout: 30_000 });
  await page.getByLabel('Full name (page 1)').fill('Asha Rao');
  await page.getByLabel('Lock the answers (flatten), so they cannot be changed').check();
  await fill(page);
  const locked = await read(await download(page, 'rich-filled-by-desk.pdf'));
  expect(locked.text).toContain('Asha Rao');
  expect(locked.fields).toEqual({});
  await expectClean(page, w);
});

test('locked answers, ₹ included, become part of the page; Hindi answers are kept and cannot be locked yet', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  await page.locator('[data-file-input]').setInputFiles([await formPdf('lock.pdf')]);
  await expect(page.locator('[data-form-status]')).toHaveText('4 fields to fill in.', { timeout: 30_000 });
  await page.getByLabel('Full name (page 1)').fill('Asha Rao ₹500');
  await page.getByLabel('Lock the answers (flatten), so they cannot be changed').check();
  await fill(page);
  const locked = await read(await download(page, 'lock-filled-by-desk.pdf'));
  expect(locked.text.replace(/\s+/g, ' ')).toMatch(/Asha Rao ₹ ?500/);
  expect(locked.fields).toEqual({});

  await page.getByRole('button', { name: 'Start again' }).click();
  await page.locator('[data-file-input]').setInputFiles([await formPdf('hindi.pdf')]);
  await expect(page.locator('[data-form-status]')).toHaveText('4 fields to fill in.', { timeout: 30_000 });
  await page.getByLabel('Full name (page 1)').fill('आशा राव');
  await fill(page);
  await expect(page.locator('[data-error]')).toHaveText(/^Desk cannot lock answers written in Hindi, or with emoji/, { timeout: 30_000 });
  await page.getByLabel('Lock the answers (flatten), so they cannot be changed').uncheck();
  await fill(page);
  await expect(page.locator('[data-notice]')).toHaveText(/letters the form's font cannot write/, { timeout: 30_000 });
  expect((await read(await download(page, 'hindi-filled-by-desk.pdf'))).fields).toMatchObject({ 'applicant.name': 'आशा राव' });
  await expectClean(page, w);
});

test('a PDF without fields says so plainly', async ({ page }) => {
  const w = await watch(page);
  await open(page);
  const doc = await PDFDocument.create();
  doc.addPage();
  await page.locator('[data-file-input]').setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }]);
  await expect(page.locator('[data-form-status]')).toHaveText(/^This PDF has no fields to fill in/, { timeout: 30_000 });
  await fill(page);
  await expect(page.locator('[data-error]')).toHaveText(/^scan\.pdf has no fields to fill in/, { timeout: 30_000 });
  await expectClean(page, w);
});
