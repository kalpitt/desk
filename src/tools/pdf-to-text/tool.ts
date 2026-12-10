import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'pdf-to-text',
  name: 'PDF to text',
  category: 'pdf',
  stamp: 'EXTRACTED',
  title: 'Copy the text out of a PDF, free and private | Desk',
  description:
    'Get the text of a PDF as plain text you can copy or save as a .txt file, with its line breaks and pages kept apart. All pages or only some. Free, no account, and the PDF stays on your device.',
  lead: 'Get the text out of a PDF, to copy or save as a .txt file.',
  action: 'Get text',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 200_000_000,
    maxTotalBytes: 200_000_000,
  },
  options: [
    { type: 'text', id: 'pages', label: 'Pages, such as 1, 3-5 (leave empty for all)', default: '', maxChars: 500 },
    { type: 'checkbox', id: 'markPages', label: 'Put the page number above each page', default: true },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF or drop it on the box.',
    'To get only some pages, type them, such as 1, 3-5. Leave the box empty for the whole file.',
    'Press Get text, then copy it or download it as a .txt file.',
  ],
  whatHappens: [
    'Desk reads the text stored in the PDF, page by page, in the order each page draws it.',
    'Line breaks stay where the lines end on the page, and each page starts on its own.',
    'Text in pictures, such as a scanned page, is not text to a PDF and cannot be copied out.',
    'Hindi and other scripts come out as typed when the PDF stores them properly. Some older PDFs store only shapes, and give garbled letters.',
  ],
  privacyNote: 'The text is read by code running in this tab, on your device, so the contents of the PDF are never sent anywhere.',
  questions: [
    {
      q: 'Why is nothing found in my scanned PDF?',
      a: 'A scan holds pictures of pages, not text. Reading text from pictures needs character recognition, which this tool does not do.',
    },
    {
      q: 'Why are two columns mixed together?',
      a: 'Desk follows the order in which the PDF draws its text. Most files draw one column after the other, but some jump between them.',
    },
    {
      q: 'Can I keep the layout, tables and fonts?',
      a: 'No. This gives plain text only, with line breaks. Tables come out as lines of words.',
    },
  ],
  related: ['pdf-to-jpg', 'split-pdf'],
};

export default tool;
