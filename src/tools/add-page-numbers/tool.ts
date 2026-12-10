import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'add-page-numbers',
  name: 'Add page numbers',
  category: 'pdf',
  stamp: 'NUMBERED',
  title: 'Add page numbers to a PDF, in English or Hindi digits, free and private | Desk',
  description:
    'Put page numbers on a PDF. Choose the corner and a style such as Page 3 of 10, and use Hindi digits if you like. Free, no account, and the files stay on your device.',
  lead: 'Number the pages of a PDF, at the bottom or the top.',
  action: 'Add page numbers',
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
      id: 'position',
      label: 'Where',
      default: 'bottom-center',
      choices: [
        { value: 'bottom-center', label: 'Bottom, in the middle' },
        { value: 'bottom-right', label: 'Bottom right' },
        { value: 'bottom-left', label: 'Bottom left' },
        { value: 'top-center', label: 'Top, in the middle' },
        { value: 'top-right', label: 'Top right' },
        { value: 'top-left', label: 'Top left' },
      ],
    },
    {
      type: 'select',
      id: 'format',
      label: 'Style',
      default: 'number',
      choices: [
        { value: 'number', label: '3' },
        { value: 'of-total', label: '3 / 10' },
        { value: 'page-of-total', label: 'Page 3 of 10' },
      ],
    },
    {
      type: 'select',
      id: 'digits',
      label: 'Digits',
      default: 'latin',
      choices: [
        { value: 'latin', label: '1, 2, 3' },
        { value: 'devanagari', label: '१, २, ३ (Hindi)' },
      ],
    },
    { type: 'number', id: 'start', label: 'First number', min: 0, max: 1_000_000, step: 1, default: 1 },
    { type: 'checkbox', id: 'skipFirst', label: 'Leave the first page (a cover) without a number', default: false },
    {
      type: 'select',
      id: 'size',
      label: 'Text size',
      default: 'medium',
      choices: [
        { value: 'small', label: 'Small' },
        { value: 'medium', label: 'Medium' },
        { value: 'large', label: 'Large' },
      ],
    },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or several, or drop them on the box.',
    'Pick where the numbers go and how they look. To start from another number, such as 5 for a chapter, change the first number.',
    'Press Add page numbers, then download the file.',
  ],
  whatHappens: [
    'Each number is real text, so it can be selected and searched, and it prints sharply at any size.',
    'Numbers are placed on the page as you see it, so turned pages get them at their own bottom edge too.',
    'With a cover page left out, numbering starts on page 2 with your first number.',
    'Everything else on the page is copied unchanged. Only the number is added on top.',
  ],
  privacyNote: 'The PDF is numbered by code running in this tab, on your device, so reports and contracts are never sent anywhere.',
  questions: [
    {
      q: 'Can the numbers be in Hindi digits?',
      a: 'Yes. Pick १, २, ३ under Digits. Desk embeds a Devanagari font for them, so they show correctly in every PDF reader.',
    },
    {
      q: 'What does "Page 3 of 10" count?',
      a: 'The last number printed in the file. With a first number of 5 and ten numbered pages, the last page says Page 14 of 14.',
    },
    {
      q: 'Can I remove the numbers later?',
      a: 'Not with Desk. Keep your original file. Desk never changes it, and the numbered copy is a new file.',
    },
  ],
  related: ['merge-pdf', 'split-pdf', 'rotate-pdf'],
};

export default tool;
