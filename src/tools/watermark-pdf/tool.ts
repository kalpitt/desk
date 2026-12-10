import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'watermark-pdf',
  name: 'Add watermark to PDF',
  category: 'pdf',
  stamp: 'MARKED',
  title: 'Add a text or logo watermark to a PDF, free and private | Desk',
  description:
    'Stamp text, in English or Hindi, or a logo across PDF pages. Put it in the middle, in a corner or repeated, and set how see-through it is. Free, no account, and the files stay on your device.',
  lead: 'Mark PDF pages with text or a logo, such as DRAFT or the name of the person a copy is for.',
  action: 'Add watermark',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: true,
    maxFiles: 20,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    {
      type: 'select',
      id: 'kind',
      label: 'Watermark',
      default: 'text',
      choices: [
        { value: 'text', label: 'Text' },
        { value: 'logo', label: 'A logo or picture' },
      ],
    },
    { type: 'text', id: 'text', label: 'Text', default: 'DRAFT', maxChars: 100, showIf: { option: 'kind', value: 'text' } },
    { type: 'image', id: 'logo', label: 'Logo', maxBytes: 10_000_000, showIf: { option: 'kind', value: 'logo' } },
    {
      type: 'select',
      id: 'place',
      label: 'Where',
      default: 'center',
      choices: [
        { value: 'center', label: 'Once, across the middle' },
        { value: 'tiled', label: 'Repeated across the page' },
        { value: 'bottom-right', label: 'Bottom right' },
        { value: 'bottom-left', label: 'Bottom left' },
        { value: 'top-right', label: 'Top right' },
        { value: 'top-left', label: 'Top left' },
      ],
    },
    { type: 'number', id: 'size', label: 'Width, as a share of the page', min: 5, max: 100, step: 1, default: 60, unit: '%', slider: true },
    { type: 'number', id: 'opacity', label: 'How solid', min: 5, max: 100, step: 5, default: 25, unit: '%', slider: true },
    { type: 'color', id: 'colour', label: 'Text colour', default: '#c00000', showIf: { option: 'kind', value: 'text' } },
    { type: 'text', id: 'pages', label: 'Pages, such as 1, 3-5 (leave empty for all)', default: '', maxChars: 500 },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or several, or drop them on the box.',
    'Type the text, or pick a logo. Choose where it goes, how wide it is and how solid it looks.',
    'Press Add watermark, then download the file.',
  ],
  whatHappens: [
    'The mark is laid over each page as a see-through picture. Text, links and form fields under it are left as they were and can still be selected.',
    'Hindi text is joined correctly. The browser draws it with a Devanagari font that Desk loads from its own site.',
    'Turned pages get the mark the right way up, placed on the page as you see it.',
    'The mark is stored once in the file and reused on every page. A long PDF grows only by the size of that one picture.',
  ],
  privacyNote: 'The PDF is marked by code running in this tab, on your device, so contracts and statements are never sent anywhere.',
  questions: [
    {
      q: 'Can someone remove the watermark?',
      a: 'A determined person with a PDF editor can delete it, because it is a layer on top of the page. For copies that must not be reused, also say who the copy is for in the text.',
    },
    {
      q: 'Can I mark only some pages?',
      a: 'Yes. Type the pages, such as 1 for the first page or 2-5 for a range. Leave the box empty to mark every page.',
    },
    {
      q: 'Is the text of the watermark searchable?',
      a: 'No. It is drawn as a picture, which keeps Hindi and every other script looking right in every PDF reader.',
    },
  ],
  related: ['add-page-numbers', 'protect-pdf', 'watermark-image'],
};

export default tool;
