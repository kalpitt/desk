import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'merge-pdf',
  name: 'Merge PDF',
  category: 'pdf',
  stamp: 'MERGED',
  title: 'Merge PDF files in your browser, free and private | Desk',
  description:
    'Combine PDF files into one, in the order you choose. Bookmarks and links between pages are kept. Free, no sign-up, and the files are merged on your device.',
  lead: 'Combine PDF files into one, in the order you choose.',
  action: 'Merge PDFs',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: true,
    minFiles: 2,
    maxFiles: 200,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 300_000_000,
    reorder: true,
  },
  options: [{ type: 'checkbox', id: 'fileBookmarks', label: 'Add a bookmark for each file', default: true }],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose two or more PDF files, or drop them on the box.',
    'Put them in order: drag a file, or use its Up and Down buttons. The first page of each file is shown so you can tell them apart.',
    'Press Merge PDFs, then download the merged file.',
  ],
  whatHappens: [
    'Every page of every file is copied into one new PDF, in the order shown. Pages are not re-compressed, so text is as sharp and selectable as before.',
    'Bookmarks and links between pages come along with each file. With "Add a bookmark for each file" on, Desk adds a bookmark named after every file and puts that file\'s bookmarks under it.',
    'Your original files are not changed.',
  ],
  privacyNote: 'The files are read and merged by code running in this tab, on your device, so this works with private documents.',
  questions: [
    {
      q: 'Can I merge password-protected PDFs?',
      a: 'Remove the password in a PDF reader first, then merge. Desk names the file that is locked.',
    },
    {
      q: 'Do forms I can type into still work after merging?',
      a: 'Yes, and answers already typed in stay. When two files use the same name for a field, the later one gets a number, so each keeps its own answer. Sums that a form works out by itself may stop working, and digital signatures do not carry over.',
    },
    {
      q: 'How many files can I merge?',
      a: 'Up to 200 files and 10,000 pages, each file up to 100 MB and 300 MB together. A phone has less memory than a computer, so very large merges work best on a computer.',
    },
    {
      q: 'Will the merged file be smaller?',
      a: 'It is usually about the size of the files added together. Fonts and images that are shared inside one file are stored once.',
    },
  ],
  related: [],
};

export default tool;
