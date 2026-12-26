import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'split-pdf',
  name: 'Split PDF',
  category: 'pdf',
  stamp: 'SPLIT',
  title: 'Split a PDF into parts or pull out pages, free and private | Desk',
  description:
    'Cut a PDF into separate files by page ranges or every few pages, or copy chosen pages into a new PDF. Many parts download as one ZIP. Free, no account, and the file stays on your device.',
  lead: 'Cut a PDF into separate files, or pull out the pages you need.',
  action: 'Split PDF',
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
      id: 'mode',
      label: 'Split by',
      default: 'ranges',
      choices: [
        { value: 'ranges', label: 'Page ranges, one file each' },
        { value: 'every', label: 'Every few pages' },
        { value: 'pick', label: 'Chosen pages, into one new file' },
      ],
    },
    { type: 'text', id: 'ranges', label: 'Ranges, such as 1-3, 4-10, 11-', default: '1-1, 2-', maxChars: 500, showIf: { option: 'mode', value: 'ranges' } },
    { type: 'number', id: 'every', label: 'Pages in each file', min: 1, max: 10_000, step: 1, default: 1, showIf: { option: 'mode', value: 'every' } },
    { type: 'text', id: 'pick', label: 'Pages to keep, such as 2, 5-7', default: '1', maxChars: 500, showIf: { option: 'mode', value: 'pick' } },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF or drop it on the box.',
    'Pick how to split. Type ranges such as 1-3, 4-10, 11- for one file per range. Or set a number of pages per file, or list the pages to copy into one new file.',
    'Press Split PDF, then download each part, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Pages are copied into the new files whole. Text stays selectable, and pictures and fonts are copied unchanged.',
    'Each part is named after the original and its pages. Pages 1 to 3 of a file called report become report-pages-1-3-split-by-desk.',
    'A range like 11- runs from page 11 to the last page. Pages can appear in more than one range.',
    'Links between pages in the same part keep working. Bookmarks, and anything that belongs to pages left out, do not carry over.',
  ],
  privacyNote: 'The PDF is split by code running in this tab, on your device, so bank statements and contracts are never sent anywhere.',
  questions: [
    {
      q: 'How do I make every page a separate PDF?',
      a: 'Pick "Every few pages" and leave the number at 1. You get one file per page, and all of them in one ZIP.',
    },
    {
      q: 'How do I take out only a few pages?',
      a: 'Pick "Chosen pages, into one new file" and type the pages, such as 2, 5-7. The new PDF has just those pages, in the order you typed.',
    },
    {
      q: 'Does splitting change the original file?',
      a: 'No. Desk makes new files from a copy in this tab. Your original PDF is left as it was.',
    },
  ],
  related: ['merge-pdf', 'rotate-pdf'],
};

export default tool;
