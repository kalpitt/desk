// Pages for one file limit on an exam or job application form, such as "photo under 20 KB", and the hub that lists
// them (/exam-forms). Each page says the limit in plain words and links to the tool that does it, with the tool's
// options already set by the address (src/shell/preset.ts). Only limits that are plain facts (a size in KB, a photo
// size in cm) or that were checked on the exam's official notice go here: never a size from memory or a blog.
import { presetHref, type PresetValue } from '../shell/preset.ts';
import type { Question, ToolDefinition } from '../shell/types.ts';
import { canonical } from './layout.ts';
import { copy } from './copy.ts';
import { html, type Safe } from './html.ts';

export const FORMS_HUB = { path: '/exam-forms', name: 'Exam and job forms' } as const;

export interface FormLink {
  /** Button text, for example "Open Compress image set to 20 KB". */
  label: string;
  tool: string;
  /** Option values for the tool, checked against its options at build time. */
  preset: Readonly<Record<string, PresetValue>>;
}

export interface FormPage {
  /** Flat URL: /<slug>. */
  slug: string;
  /** Short name in the hub list and the breadcrumb. */
  name: string;
  /** The heading: what people search for. */
  h1: string;
  /** Full <title>. */
  title: string;
  description: string;
  lead: string;
  /** The limit, as rows of a small table: [what, value]. */
  target: readonly (readonly [string, string])[];
  /** Where the limit comes from, for limits set by an exam's notice. */
  source?: { label: string; url: string; checked: string };
  /** The first link is the main button. */
  links: readonly FormLink[];
  steps: readonly string[];
  questions: readonly Question[];
}

export const FORM_PAGES: readonly FormPage[] = [
  {
    slug: 'resize-image-to-20kb',
    name: 'Photo under 20 KB',
    h1: 'Resize a photo to under 20 KB',
    title: 'Resize a photo to under 20 KB for an online form, free | Desk',
    description:
      'Make a JPG photo 20 KB or smaller for an exam or job application form. Desk finds the best quality that fits, in your browser. The photo never leaves your device.',
    lead: 'For forms that refuse a photo over 20 KB. Desk keeps as much quality as fits in 20 KB and saves it as JPG.',
    target: [
      ['File size', '20 KB or less (20,000 bytes)'],
      ['File type', 'JPG'],
    ],
    links: [{ label: 'Open Compress image set to 20 KB', tool: 'compress-image', preset: { mode: 'size', targetKb: 20, allowShrink: true, format: 'jpeg' } }],
    steps: [
      'Press the button above. Compress image opens with Size in KB set to 20 and Save as set to JPG.',
      'Choose your photo. A photo from a phone camera is fine.',
      'Press Compress images. Desk shows the new size, then download the photo and attach it to the form.',
    ],
    questions: [
      {
        q: 'Will the photo still look clear at 20 KB?',
        a: 'Yes, for a face. A phone photo has far more pixels than a form shows. Desk lowers the quality first, then the number of pixels, until the file fits. Fine detail such as hair gets softer.',
      },
      {
        q: 'The form says 20 KB. Is 20 KB on Desk the same?',
        a: 'Desk counts 1 KB as 1,000 bytes. A file Desk calls 20 KB is at most 20,000 bytes. Forms that count 1 KB as 1,024 bytes allow up to 20,480 bytes. The photo fits under either rule.',
      },
      {
        q: 'My form also gives a size in cm or pixels. What do I do?',
        a: 'Use Resize image instead. Pick the size from your form, such as Photo 35 × 45 mm under Ready-made size, then set File size to "No bigger than a size in KB" and type 20.',
      },
      {
        q: 'The form says the photo must be at least 10 KB. Can Desk do that?',
        a: 'Desk picks the highest quality that fits under 20 KB. The result is usually close to 20 KB. Check the size Desk shows before you attach it.',
      },
    ],
  },
  {
    slug: 'resize-image-to-50kb',
    name: 'Photo under 50 KB',
    h1: 'Resize a photo to under 50 KB',
    title: 'Resize a photo to under 50 KB for an application form, free | Desk',
    description:
      'Make a JPG photo 50 KB or smaller for an online application form. Desk keeps the most quality that fits, in your browser. The photo never leaves your device.',
    lead: 'For forms with a 50 KB limit on the photo. At 50 KB a face keeps plenty of detail.',
    target: [
      ['File size', '50 KB or less (50,000 bytes)'],
      ['File type', 'JPG'],
    ],
    links: [
      { label: 'Open Compress image set to 50 KB', tool: 'compress-image', preset: { mode: 'size', targetKb: 50, allowShrink: true, format: 'jpeg' } },
      {
        label: 'Or open Resize image set to 3.5 × 4.5 cm and 50 KB',
        tool: 'resize-image',
        preset: { by: 'preset', preset: 'photo-35x45', limit: 'kb', maxKb: 50, format: 'jpeg' },
      },
    ],
    steps: [
      'Press the button above. Compress image opens with Size in KB set to 50 and Save as set to JPG.',
      'Choose your photo, or up to 50 photos at once.',
      'Press Compress images and check the new size. Download the photo and attach it to the form.',
    ],
    questions: [
      {
        q: 'My form gives a range, such as 20 KB to 50 KB. Will the photo fit?',
        a: 'Usually. Desk aims for the highest quality under 50 KB, and a phone photo comes out well above 20 KB. Check the size Desk shows before you attach it.',
      },
      {
        q: 'Why is the result a few KB under 50 KB?',
        a: 'Desk tries qualities between 10% and 95% and keeps the best one that fits. The next step up would be over 50 KB.',
      },
      {
        q: 'Can I use a PNG or a screenshot?',
        a: 'Yes. Save as is set to JPG, which turns a PNG into a JPG. JPG has no see-through parts. Any see-through area turns white.',
      },
      {
        q: 'My form also gives a photo size in cm. What do I do?',
        a: 'Use the second link above. Resize image cuts the photo to 3.5 × 4.5 cm and keeps it under 50 KB in one go.',
      },
    ],
  },
  {
    slug: 'resize-signature-10-20kb',
    name: 'Signature 10 to 20 KB',
    h1: 'Resize a signature to between 10 and 20 KB',
    title: 'Resize a signature to between 10 KB and 20 KB, free | Desk',
    description:
      'Make a photographed or scanned signature a JPG between 10 KB and 20 KB for an online form. Free, in your browser. The signature never leaves your device.',
    lead: 'Many application forms take the signature as a JPG between 10 KB and 20 KB. Cut the photo to the ink, then bring it under 20 KB here.',
    target: [
      ['File size', '10 KB to 20 KB'],
      ['File type', 'JPG'],
    ],
    links: [
      { label: 'Open Compress image set to 20 KB', tool: 'compress-image', preset: { mode: 'size', targetKb: 20, allowShrink: true, format: 'jpeg' } },
      { label: 'Open Crop image to cut the photo to the signature', tool: 'crop-image', preset: {} },
    ],
    steps: [
      'Sign on plain white paper with a black or blue pen. Photograph it in daylight, straight from above, or scan it.',
      'Open Crop image from the link above. Cut the photo down to the signature, with a little white space round it.',
      'Open Compress image from the button above, choose the cut photo and press Compress images.',
      'Check the size Desk shows. If it is under 10 KB, see the first question below.',
    ],
    questions: [
      {
        q: 'What if the signature comes out under 10 KB?',
        a: 'A small, clean signature can be under 10 KB even at high quality. Pick Quality instead of Size in KB, move it to 95% and run it again. If it is still under 10 KB, open Resize image, make it wider (such as 600 pixels) and save it as JPG.',
      },
      {
        q: 'Why cut the photo before compressing?',
        a: 'A photo of a whole page is mostly blank paper. Cut it to the signature first. Then the 20 KB is spent on the ink, and the signature comes out sharper.',
      },
      {
        q: 'My form gives the signature a size in pixels or cm. What do I do?',
        a: 'Open Resize image, type that width and height, and pick "fill exactly and trim the edges". Then set File size to "No bigger than a size in KB" and type 20.',
      },
    ],
  },
  {
    slug: 'passport-size-photo',
    name: 'Passport-size photo 3.5 × 4.5 cm',
    h1: 'Passport-size photo, 3.5 × 4.5 cm',
    title: 'Make a passport-size photo, 3.5 × 4.5 cm, free and private | Desk',
    description:
      'Resize a photo to passport size, 3.5 × 4.5 cm (413 × 531 pixels at 300 dots per inch), with a size limit in KB if your form has one. Free, in your browser. The photo never leaves your device.',
    lead: 'On most Indian application forms, passport size means 3.5 × 4.5 cm. Desk cuts your photo to this size from the middle, at print resolution.',
    target: [
      ['Size', '3.5 × 4.5 cm (35 × 45 mm)'],
      ['Pixels', '413 × 531, at 300 dots per inch'],
      ['File type', 'JPG'],
    ],
    links: [
      { label: 'Open Resize image set to 3.5 × 4.5 cm', tool: 'resize-image', preset: { by: 'preset', preset: 'photo-35x45', limit: 'none', format: 'jpeg' } },
      { label: '3.5 × 4.5 cm, no bigger than 50 KB', tool: 'resize-image', preset: { by: 'preset', preset: 'photo-35x45', limit: 'kb', maxKb: 50, format: 'jpeg' } },
      { label: '3.5 × 4.5 cm, no bigger than 20 KB', tool: 'resize-image', preset: { by: 'preset', preset: 'photo-35x45', limit: 'kb', maxKb: 20, format: 'jpeg' } },
    ],
    steps: [
      'Take a photo against a plain light wall, facing the camera, with your face near the middle.',
      'Press the button above, or one of the links under it if your form also sets a size in KB.',
      'Choose the photo and press Resize images. The new photo is 413 × 531 pixels.',
      'Download it and attach it to the form, or print it at 3.5 × 4.5 cm.',
    ],
    questions: [
      {
        q: 'Why 413 × 531 pixels?',
        a: '3.5 cm is 1.38 inches and 4.5 cm is 1.77 inches. At 300 dots per inch, the usual print resolution, that makes 413 × 531 pixels.',
      },
      {
        q: 'Does Desk change the background or find my face?',
        a: 'No. Desk changes only the size and shape. It keeps the middle of the photo and trims the edges. Start with a photo on a plain light background, with your face in the middle.',
      },
      {
        q: 'My form wants another size, such as 2 × 2 inches.',
        a: 'Open Resize image and pick Photo 2 × 2 inch under Ready-made size. For any other size, type the width and height in pixels and pick "fill exactly and trim the edges".',
      },
    ],
  },
  {
    slug: 'compress-pdf-to-100kb',
    name: 'PDF under 100 KB',
    h1: 'Compress a PDF to under 100 KB',
    title: 'Compress a PDF to under 100 KB for an online form, free | Desk',
    description:
      'Bring a scanned certificate or document under 100 KB for an exam or job form. Desk shrinks the photos inside the PDF, in your browser. The file never leaves your device.',
    lead: 'For forms that take documents only up to 100 KB, such as a scanned certificate or mark sheet.',
    target: [
      ['File size', '100 KB or less (100,000 bytes)'],
      ['File type', 'PDF'],
    ],
    links: [{ label: 'Open Compress PDF set to 100 KB', tool: 'compress-pdf', preset: { level: 'size', targetKb: 100 } }],
    steps: [
      'Press the button above. Compress PDF opens with To a size in KB set to 100.',
      'Choose the PDF. A scan from a phone app or a scanner shrinks best.',
      'Press Compress PDF. Desk shows the new size. Download the file and attach it to the form.',
    ],
    questions: [
      {
        q: 'Which PDFs can get under 100 KB?',
        a: 'Scans and PDFs made of photos shrink the most, and a one-page scan usually fits. A PDF of typed text is mostly fonts and text, which Desk does not change. A long one may not get that small.',
      },
      {
        q: 'What if it is still over 100 KB?',
        a: 'Desk gives you the smallest version it could make and says so. Keep only the pages the form needs with Split PDF, then compress again.',
      },
      {
        q: 'I have photos of the pages, not a PDF. What do I do?',
        a: 'Make the photos small first. Open Compress image, pick Size in KB and type 45 for a PDF of two pages. Then put them in one PDF with JPG to PDF. It stores each JPG as it is, and the PDF comes out only a few KB bigger than the photos together.',
      },
      {
        q: 'Will the text get blurry?',
        a: 'Typed text and lines are never changed. They print as sharply as before. Scanned pages are photos, and at 100 KB they get softer. Check the result before you send it.',
      },
    ],
  },
  {
    slug: 'compress-pdf-to-200kb',
    name: 'PDF under 200 KB',
    h1: 'Compress a PDF to under 200 KB',
    title: 'Compress a PDF to under 200 KB for an application form, free | Desk',
    description:
      'Bring a PDF under 200 KB for an exam, job or admission form. Desk tries the gentlest setting first and gives the sharpest pages that fit. The file never leaves your device.',
    lead: 'For forms with a 200 KB limit on documents. That is room for a few scanned pages.',
    target: [
      ['File size', '200 KB or less (200,000 bytes)'],
      ['File type', 'PDF'],
    ],
    links: [{ label: 'Open Compress PDF set to 200 KB', tool: 'compress-pdf', preset: { level: 'size', targetKb: 200 } }],
    steps: [
      'Press the button above. Compress PDF opens with To a size in KB set to 200.',
      'Choose the PDF, or up to 10 PDFs at once. Each one is brought under 200 KB on its own.',
      'Press Compress PDF and check the new sizes. Download the files and attach them to the form.',
    ],
    questions: [
      {
        q: 'How many scanned pages fit in 200 KB?',
        a: 'It depends on the pages. Black text on white paper packs much smaller than a page full of photos. Desk tries gentle settings first and gives the sharpest result that fits.',
      },
      {
        q: 'What is the difference between Strong and To a size in KB?',
        a: 'Strong always uses the same setting. To a size in KB starts gentler and stops at the first setting that fits. With a loose limit, the pages come out sharper.',
      },
      {
        q: 'Will a PDF I made on a computer shrink?',
        a: 'Only a little, unless it has photos in it. A PDF made on a computer is mostly text and fonts, and those are already packed tightly.',
      },
      {
        q: 'Can I compress a PDF that has a password?',
        a: 'Remove the password first with Unlock PDF, using the password you know, then compress it.',
      },
    ],
  },
];

/** The address each link opens, checked against the tool's options. */
export function formHref(link: FormLink, tools: ReadonlyMap<string, ToolDefinition>): string {
  const tool = tools.get(link.tool);
  if (!tool) throw new Error(`Form page links to unknown tool ${link.tool}`);
  return presetHref(tool.slug, tool.options, link.preset);
}

function breadcrumb(here: string, parent?: { path: string; name: string }): Safe {
  return html`<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Desk</a> <span aria-hidden="true">/</span> ${
    parent ? html`<a href="${parent.path}">${parent.name}</a> <span aria-hidden="true">/</span> ` : ''
  }<span aria-current="page">${here}</span></nav>`;
}

export function formPageBody(p: FormPage, tools: ReadonlyMap<string, ToolDefinition>, others: readonly FormPage[]): Safe {
  const [main, ...more] = p.links;
  if (!main) throw new Error(`Form page ${p.slug} has no link to a tool`);
  return html`${breadcrumb(p.name, FORMS_HUB)}
<h1>${p.h1}</h1>
<p class="lead">${p.lead} ${copy.promise}</p>
<section class="form-target" aria-labelledby="target-h">
<h2 id="target-h">The limit</h2>
<dl>${p.target.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
${p.source ? html`<p class="form-source">Source: <a href="${p.source.url}">${p.source.label}</a>, checked on ${p.source.checked}.</p>` : ''}
<p class="form-go"><a class="button button-primary" href="${formHref(main, tools)}">${main.label}</a></p>
${more.length > 0 ? html`<ul class="form-more">${more.map((l) => html`<li><a href="${formHref(l, tools)}">${l.label}</a></li>`)}</ul>` : ''}
</section>
<div class="about">
<h2>How to do it</h2>
<ol>${p.steps.map((s) => html`<li>${s}</li>`)}</ol>
<h2>Questions</h2>
${p.questions.map((q) => html`<h3>${q.q}</h3>
<p>${q.a}</p>
`)}${others.length > 0 ? html`<h2>Other form limits</h2>
<ul class="related">${others.map((o) => html`<li><a href="/${o.slug}">${o.h1}</a></li>`)}</ul>
` : ''}</div>`;
}

export function formsHubBody(pages: readonly FormPage[]): Safe {
  return html`${breadcrumb(FORMS_HUB.name)}
<h1>Photo, signature and PDF sizes for exam and job forms</h1>
<p class="lead">Online application forms often refuse a file that is too big or the wrong size. Pick the limit your form gives, and Desk opens the right tool, already set for it. ${copy.promise}</p>
<ul class="form-list">${pages.map((p) => html`<li><a href="/${p.slug}">${p.h1}</a></li>`)}</ul>
<div class="about">
<h2>Before you upload</h2>
<p>Each exam sets its own limits, and they can change from one year to the next. Check the official notice of your exam for the exact size, type and background colour it wants, then use the page above that matches.</p>
</div>`;
}

function crumbs(items: readonly { name: string; path?: string }[]): unknown {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, ...(it.path ? { item: canonical(it.path) } : {}) })),
  };
}

export function formPageLd(p: FormPage): unknown {
  return crumbs([{ name: 'Desk', path: '/' }, { name: FORMS_HUB.name, path: FORMS_HUB.path }, { name: p.name }]);
}

export function formsHubLd(): unknown {
  return crumbs([{ name: 'Desk', path: '/' }, { name: FORMS_HUB.name }]);
}
