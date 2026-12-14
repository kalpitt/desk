import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'compress-pdf',
  name: 'Compress PDF',
  category: 'pdf',
  stamp: 'COMPRESSED',
  title: 'Compress a PDF without blurring its text, free and private | Desk',
  description:
    'Make PDF files smaller by shrinking the photos inside and packing the rest tighter. Text is left unchanged and selectable. Free, no account, and files stay on your device.',
  lead: 'Make a PDF smaller to email or upload, with its text still sharp and selectable.',
  action: 'Compress PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: true,
    maxFiles: 10,
    maxFileBytes: 150_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    {
      type: 'select',
      id: 'level',
      label: 'How much',
      choices: [
        { value: 'balanced', label: 'Balanced (good for printing)' },
        { value: 'strong', label: 'Strong (smallest, for screens)' },
        { value: 'lossless', label: 'Lossless (photos untouched)' },
      ],
      default: 'balanced',
    },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose one or more PDF files, or drop them on the box.',
    'Pick how much to compress. Balanced suits most files.',
    'Press Compress PDF and download the smaller files.',
  ],
  whatHappens: [
    'Photos stored as JPG are saved again at a lower quality. Very large ones also get fewer pixels: about 150 dots per inch across an A4 page on Balanced, about 100 on Strong.',
    'A new photo is used only when it is clearly smaller than the old one.',
    'Text, fonts and drawings are packed tighter but never changed. Text prints as crisply as before, and you can still select and search it.',
    'Leftovers from earlier edits that nothing in the file uses are dropped.',
    'If the result is not smaller, you get your original file back, unchanged.',
  ],
  privacyNote: 'The PDF is compressed by code running in this tab, on your device. It is not uploaded anywhere, including to Desk.',
  questions: [
    {
      q: 'Why did my PDF barely shrink?',
      a: 'Most of a text-only PDF is fonts and text, which are already packed. Scanned pages in black and white use their own packing, which Desk leaves alone, and so are photos in CMYK colour or JPEG 2000: the result tells you when that happens. PDFs full of photos shrink the most.',
    },
    {
      q: 'Does Desk turn pages into pictures?',
      a: 'No. Some compressors do, which makes text blurry and impossible to select. Desk only changes the photos inside the page.',
    },
    {
      q: 'Can it compress a password-protected PDF?',
      a: 'Not while it is locked. Remove the password with Unlock PDF first, then compress it.',
    },
  ],
  related: ['merge-pdf', 'split-pdf', 'compress-image', 'unlock-pdf'],
};

export default tool;
