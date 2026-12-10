import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'crop-pdf',
  name: 'Crop PDF',
  category: 'pdf',
  stamp: 'CROPPED',
  title: 'Crop PDF pages to cut wide margins, free and private | Desk',
  description:
    'Cut the white margins or the edges off every page of a PDF, or only the pages you list. Drag a box over the first page and every chosen page is cropped the same way. Free, no account, and the file stays on your device.',
  lead: 'Cut wide margins and edges off PDF pages by dragging a box over the first page.',
  action: 'Crop PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 100_000_000,
  },
  options: [
    { type: 'region', id: 'area', label: 'Area to keep', source: 'preview' },
    { type: 'text', id: 'pages', label: 'Pages to crop, such as 1, 3-5, 8 (leave empty for all)', default: '', maxChars: 500 },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or drop it on the box. Its first page appears under Area to keep.',
    'Drag the box or its corners over the part of the page to keep. To crop only some pages, type them: 2 for one page, 3-5 for a range, 10- for page 10 to the end.',
    'Press Crop PDF, then download the file.',
  ],
  whatHappens: [
    'Desk sets the crop box of each chosen page: the part that viewers show and printers print.',
    'The box is kept as a share of the page, so a page twice the size is cropped at twice the size, in the same place.',
    'Text stays selectable and pictures keep their quality, because the page contents are not redrawn.',
    'The part outside the box is hidden, not deleted. It is still inside the file, and some programs can show it again.',
  ],
  privacyNote: 'The PDF is changed by code running in this tab, on your device. It is not uploaded anywhere, including to Desk.',
  questions: [
    {
      q: 'Can I use this to remove private details from a page?',
      a: 'No. Cropping hides the edges of a page, but what was there is still inside the file. To share a page without some details, make a new PDF that never had them, such as a scan of a paper copy with those details covered.',
    },
    {
      q: 'My pages are different sizes. What happens?',
      a: 'Each chosen page keeps the same share of itself as the box keeps of page 1. Crop pages of one size together, and run the tool again for the others.',
    },
    {
      q: 'Can I undo a crop later?',
      a: 'Keep your original file for that. Desk does not offer an undo, but the cut-off parts are still inside the cropped file, so some PDF editors can reset the crop box.',
    },
  ],
  related: ['rotate-pdf', 'split-pdf', 'compress-pdf'],
};

export default tool;
