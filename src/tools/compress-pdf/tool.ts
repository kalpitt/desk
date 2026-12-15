import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'compress-pdf',
  name: 'Compress PDF',
  category: 'pdf',
  stamp: 'COMPRESSED',
  title: 'Compress a PDF without blurring its text, free and private | Desk',
  description:
    'Make PDF files smaller, or under a size in KB such as 200 KB for a form, by shrinking the photos inside and packing the rest tighter. Text is left unchanged and selectable. Free, and files stay on your device.',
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
        { value: 'size', label: 'To a size in KB' },
      ],
      default: 'balanced',
    },
    { type: 'number', id: 'targetKb', label: 'Largest size per file', min: 10, max: 150_000, step: 1, default: 200, unit: 'KB', showIf: { option: 'level', value: 'size' } },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose one or more PDF files, or drop them on the box.',
    'Pick how much to compress. Balanced suits most files. If a form sets a limit such as "under 200 KB", pick To a size in KB and type 200.',
    'Press Compress PDF and download the smaller files.',
  ],
  whatHappens: [
    'Photos stored as JPG are saved again at a lower quality. Very large ones also get fewer pixels: about 150 dots per inch across an A4 page on Balanced, about 100 on Strong.',
    'A new photo is used only when it is clearly smaller than the old one.',
    'With To a size in KB, Desk tries Balanced first, then stronger settings, down to about 70 dots per inch across an A4 page. It keeps the first result that fits. If none fits, you get the smallest one and a note saying so.',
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
      q: 'How do I get a PDF under 100 KB or 200 KB for a form?',
      a: 'Pick To a size in KB and type the limit. Scanned pages and photos can shrink a lot. A PDF of typed text is mostly fonts and text, which Desk does not change, so it may not get much smaller. Then try fewer pages. Split PDF keeps only the pages the form needs.',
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
