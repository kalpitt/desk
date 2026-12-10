import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'pdf-to-jpg',
  name: 'PDF to JPG',
  category: 'pdf',
  stamp: 'CONVERTED',
  title: 'Convert PDF pages to JPG or PNG images, free and private | Desk',
  description:
    'Save each page of a PDF as a JPG or PNG picture, at the resolution you choose. All pages or only some, with every picture in one ZIP. Free, no account, and the PDF stays on your device.',
  lead: 'Save PDF pages as JPG or PNG pictures.',
  action: 'Convert pages',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 200_000_000,
    maxTotalBytes: 200_000_000,
  },
  options: [
    {
      type: 'select',
      id: 'dpi',
      label: 'Resolution',
      default: '150',
      choices: [
        { value: '72', label: 'Screen, 72 dots per inch (small files)' },
        { value: '150', label: 'Standard, 150 dots per inch' },
        { value: '300', label: 'Print, 300 dots per inch' },
        { value: '600', label: 'Fine detail, 600 dots per inch (big files)' },
      ],
    },
    {
      type: 'select',
      id: 'format',
      label: 'Save as',
      default: 'jpeg',
      choices: [
        { value: 'jpeg', label: 'JPG (smaller, for photos and scans)' },
        { value: 'png', label: 'PNG (sharp text and lines)' },
      ],
    },
    { type: 'text', id: 'pages', label: 'Pages, such as 1, 3-5 (leave empty for all)', default: '', maxChars: 500 },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose a PDF or drop it on the box.',
    'Pick a resolution and JPG or PNG. To convert only some pages, type them, such as 1, 3-5.',
    'Press Convert pages, then download each picture, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Your browser draws each page on a white background, using the same PDF reader that is built into Firefox.',
    'At 150 dots per inch an A4 page becomes about 1240 × 1754 pixels. 300 suits printing.',
    'Each picture is named after the PDF and its page number, so they stay in order.',
    'Form fields and comments that are part of the page are drawn too.',
  ],
  privacyNote: 'Pages are drawn by code running in this tab, on your device, so statements and contracts never go anywhere.',
  questions: [
    {
      q: 'Which resolution should I pick?',
      a: 'Standard (150) is right for sharing and reading on a screen. Pick Print (300) for printing or small text, and Fine detail only when you need to zoom in close.',
    },
    {
      q: 'JPG or PNG?',
      a: 'JPG gives smaller files and suits scanned pages and photos. PNG keeps text and lines perfectly sharp, in a bigger file.',
    },
    {
      q: 'Can I convert a password-protected PDF?',
      a: 'Desk cannot open a locked PDF here. Remove the password first, then convert the unlocked copy.',
    },
  ],
  related: ['jpg-to-pdf', 'split-pdf'],
};

export default tool;
