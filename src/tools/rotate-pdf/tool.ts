import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'rotate-pdf',
  name: 'Rotate PDF',
  category: 'pdf',
  stamp: 'ROTATED',
  title: 'Rotate PDF pages and save them that way, free and private | Desk',
  description:
    'Turn every page of a PDF, or only the pages you list, by 90 or 180 degrees. The turn is saved in the file, so it opens the right way up everywhere. Free, no account, and the files stay on your device.',
  lead: 'Turn PDF pages the right way up and save them like that.',
  action: 'Rotate PDF',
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
      id: 'turn',
      label: 'Turn',
      default: '90',
      choices: [
        { value: '90', label: 'A quarter turn clockwise' },
        { value: '270', label: 'A quarter turn anticlockwise' },
        { value: '180', label: 'Upside down (half turn)' },
      ],
    },
    { type: 'text', id: 'pages', label: 'Pages, such as 1, 3-5, 8 (leave empty for all)', default: '', maxChars: 500 },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or several, or drop them on the box.',
    'Pick the turn. To turn only some pages, type them: 2 for one page, 3-5 for a range, 10- for page 10 to the end.',
    'Press Rotate PDF, then download the file.',
  ],
  whatHappens: [
    'Desk changes the rotation setting saved with each chosen page. Every PDF viewer reads that setting and shows the page turned.',
    'The page contents are not redrawn: text stays selectable and pictures keep their quality.',
    'A page that was already turned is turned further, by the amount you pick.',
    'With several files, the same pages are turned in each one.',
  ],
  privacyNote: 'The PDF is changed by code running in this tab, on your device, so contracts and statements never go anywhere.',
  questions: [
    {
      q: 'I rotated the page in my viewer. Why is it still sideways when I send it?',
      a: 'Most viewers only turn the page on your screen and do not save it. Desk saves the turn in the file, so it opens the right way up for everyone.',
    },
    {
      q: 'Can I turn just one scanned page?',
      a: 'Yes. Type its page number, such as 4, in the Pages box. Leave the box empty to turn every page.',
    },
    {
      q: 'Does rotating reduce the quality?',
      a: 'No. Only the rotation setting of the page changes. The text and pictures inside are left exactly as they were.',
    },
  ],
  related: ['merge-pdf'],
};

export default tool;
