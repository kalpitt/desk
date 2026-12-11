import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'annotate-pdf',
  name: 'Annotate PDF',
  category: 'pdf',
  stamp: 'MARKED',
  title: 'Annotate a PDF: put text and shapes on its pages, free and private | Desk',
  description:
    'Add text, white boxes, boxes and lines on top of PDF pages. Type in English or Hindi, drag each mark into place, and download the file. Free, no account, and the file stays on your device.',
  lead: 'Add text, white boxes, boxes and lines on top of PDF pages.',
  action: 'Save marked PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 100_000_000,
  },
  options: [
    { type: 'number', id: 'page', label: 'Page to work on', min: 1, max: 100_000, step: 1, default: 1 },
    { type: 'marks', id: 'marks', label: 'Your marks', page: 'page' },
  ],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose a PDF. Its first page appears under Your marks.',
    'Press Add text, Add white box, Add box or Add line. Drag the mark into place, and drag its corner to change its size.',
    'For text, type in the Text box. Pick a size and a colour for the mark you are working on.',
    'To mark another page, type its number in Page to work on. Marks on other pages are kept.',
    'Press Save marked PDF, then download the file.',
  ],
  whatHappens: [
    'Desk adds your marks on top of the pages. It never edits or removes what is already in the PDF.',
    'A white box covers what is under it, but does not delete it. The covered text is still in the file and can be copied out, so do not use a white box to hide private details.',
    'Text in English, numbers and ₹ is real text that can be selected and searched. Hindi words are added as a picture of the text. That keeps their letters joined the right way.',
  ],
  privacyNote: 'Your PDF and your marks stay in this tab, on your device. Desk does not upload them anywhere.',
  questions: [
    {
      q: 'Can I change the words already in the PDF?',
      a: 'No. Desk adds marks on top and never edits existing text. To replace a word, cover it with a white box and add your own text over it. The old word is still in the file underneath.',
    },
    {
      q: 'Will a white box hide private details safely?',
      a: 'No. It only covers them on screen and on paper. The details stay in the file and can be copied out or found by search.',
    },
    {
      q: 'Can I write in Hindi?',
      a: 'Yes. Hindi text keeps its joined letters. It is added as a picture of the text, so it cannot be selected or searched.',
    },
  ],
  related: ['sign-pdf', 'fill-pdf-form', 'watermark-pdf'],
};

export default tool;
