import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'jpg-to-pdf',
  name: 'JPG to PDF',
  category: 'pdf',
  stamp: 'CONVERTED',
  title: 'Convert JPG, PNG and WebP images to one PDF, free and private | Desk',
  description:
    'Put photos and scans into one PDF, one picture per page, in the order you choose. A4, Letter or each picture\'s own shape, with margins. JPG, PNG and WebP. Free, no account, and the images stay on your device.',
  lead: 'Put photos and scans into one PDF, one picture per page.',
  action: 'Make PDF',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: true,
    maxFiles: 200,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
    reorder: true,
  },
  options: [
    {
      type: 'select',
      id: 'pageSize',
      label: 'Page size',
      default: 'a4',
      choices: [
        { value: 'a4', label: 'A4' },
        { value: 'letter', label: 'US Letter' },
        { value: 'fit', label: 'Sized to each picture' },
      ],
    },
    {
      type: 'select',
      id: 'orientation',
      label: 'Page direction',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Follow each picture' },
        { value: 'portrait', label: 'Always upright (portrait)' },
        { value: 'landscape', label: 'Always sideways (landscape)' },
      ],
    },
    {
      type: 'select',
      id: 'margin',
      label: 'Margin',
      default: 'small',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'small', label: 'Small (10 mm)' },
        { value: 'large', label: 'Large (20 mm)' },
      ],
    },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP images (up to 200) or drop them on the box.',
    'Put them in order: drag a picture, or use its Up and Down buttons. Each picture becomes one page.',
    'Pick the page size and margin, then press Make PDF and download the file.',
  ],
  whatHappens: [
    'JPG photos go into the PDF without being compressed again, so they keep their quality. Hidden data such as where a photo was taken is left out.',
    'Each picture is centred and made as large as fits inside the margins, without stretching.',
    'Phone photos are turned the right way up. WebP images and turned photos are saved inside the PDF as high-quality JPG, and PNG transparency is kept.',
    'With "Follow each picture", a wide picture gets a sideways page and a tall one an upright page.',
  ],
  privacyNote: 'The PDF is put together by code running in this tab, on your device, so scans of ID cards and documents are never sent anywhere.',
  questions: [
    {
      q: 'Will the photos lose quality?',
      a: 'Not for JPG. Desk puts the original picture data into the PDF unchanged. Only WebP images and phone photos that need turning are saved again, at high quality.',
    },
    {
      q: 'How do I change the order of the pages?',
      a: 'Before pressing Make PDF, drag the pictures into order, or use the Up and Down buttons next to each one.',
    },
    {
      q: 'Can I add iPhone HEIC photos?',
      a: 'Desk cannot open HEIC yet. On an iPhone, turn on Settings, Camera, Formats, Most Compatible, and new photos are saved as JPG.',
    },
  ],
  related: ['merge-pdf', 'compress-image'],
};

export default tool;
