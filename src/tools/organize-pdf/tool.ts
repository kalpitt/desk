import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'organize-pdf',
  name: 'Organize PDF pages',
  category: 'pdf',
  stamp: 'ORGANIZED',
  title: 'Reorder and delete PDF pages by dragging, free and private | Desk',
  description:
    'See every page of a PDF, drag pages into a new order, and delete the ones you do not need, with undo. Deleted pages are left out of the new file completely. Free, no account, and the file stays on your device.',
  lead: 'Put PDF pages in a new order and delete the ones you do not need.',
  action: 'Save PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 100_000_000,
  },
  options: [{ type: 'pages', id: 'order', label: 'Pages' }],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or drop it on the box. A picture of every page appears under Pages.',
    'Drag a page to its new place. Or tick pages, then press Move earlier, Move later, Move to start, Move to end or Delete. Undo takes back the last step.',
    'Press Save PDF, then download the file.',
  ],
  whatHappens: [
    'Desk copies the pages you kept, in your order, into a new PDF. Text stays selectable and pictures keep their quality.',
    'A deleted page is not hidden. It is left out of the new file completely, along with anything only that page used.',
    'Bookmarks and links inside the file follow their pages to the new place. Ones that pointed at a deleted page are removed.',
    'Form fields look the same but may stop taking typing, so fill in forms first. Files attached to the PDF as a whole and digital signatures do not carry over.',
  ],
  privacyNote: 'The PDF is rearranged by code running in this tab, on your device. It is not uploaded anywhere, including to Desk.',
  questions: [
    {
      q: 'Can I get a deleted page back?',
      a: 'Before you press Save PDF, press Undo. After that, the new file does not have the page: choose the original file again.',
    },
    {
      q: 'Can I move a page using only the keyboard?',
      a: 'Yes. Tab to the page, tick it with the space bar, then use the Move buttons. Each press moves it one place, or straight to the start or the end.',
    },
    {
      q: 'Is there a page limit?',
      a: 'Files up to 100 MB open here. Pictures are drawn for the first 2,000 pages. Later pages show as numbered boxes and still move and delete normally.',
    },
  ],
  related: ['merge-pdf', 'split-pdf', 'rotate-pdf'],
};

export default tool;
