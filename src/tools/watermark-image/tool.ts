import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'watermark-image',
  name: 'Add watermark to image',
  category: 'images',
  stamp: 'MARKED',
  title: 'Add a text or logo watermark to photos, free and private | Desk',
  description:
    'Stamp text, in English or Hindi, or your logo on JPG, PNG and WebP pictures. Choose the corner or repeat it across the picture, and set how see-through it is. Up to 50 at once, free, and the pictures stay on your device.',
  lead: 'Put text or a logo on your pictures, so a copy shows who it was meant for.',
  action: 'Add watermark',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    {
      type: 'select',
      id: 'kind',
      label: 'Watermark',
      default: 'text',
      choices: [
        { value: 'text', label: 'Text' },
        { value: 'logo', label: 'A logo or picture' },
      ],
    },
    { type: 'text', id: 'text', label: 'Text', default: 'For verification only', maxChars: 100, showIf: { option: 'kind', value: 'text' } },
    { type: 'image', id: 'logo', label: 'Logo', maxBytes: 10_000_000, showIf: { option: 'kind', value: 'logo' } },
    {
      type: 'select',
      id: 'place',
      label: 'Where',
      default: 'tiled',
      choices: [
        { value: 'tiled', label: 'Repeated across the picture' },
        { value: 'center', label: 'Once, in the middle' },
        { value: 'bottom-right', label: 'Bottom right' },
        { value: 'bottom-left', label: 'Bottom left' },
        { value: 'top-right', label: 'Top right' },
        { value: 'top-left', label: 'Top left' },
      ],
    },
    { type: 'number', id: 'size', label: 'Width, as a share of the picture', min: 5, max: 100, step: 1, default: 30, unit: '%', slider: true },
    { type: 'number', id: 'opacity', label: 'How solid', min: 5, max: 100, step: 5, default: 40, unit: '%', slider: true },
    { type: 'color', id: 'colour', label: 'Text colour', default: '#ffffff', showIf: { option: 'kind', value: 'text' } },
  ],
  timeoutMs: 180_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP pictures (up to 50) or drop them on the box.',
    'Type the text, or pick a logo. Choose where it goes, how wide it is and how solid it looks.',
    'Press Add watermark, then download each picture, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Text gets a thin outline in black or white, so it can be read on light and dark parts of a photo.',
    'Hindi text is joined correctly, drawn with a Devanagari font that Desk loads from its own site.',
    'Repeated marks run across the whole picture at a slant, which makes them hard to crop or paint out.',
    'The picture is saved again in its own format: PNG without loss, JPG and WebP at high quality.',
  ],
  privacyNote: 'Pictures are marked by code running in this tab, on your device. ID cards and documents are never sent anywhere.',
  questions: [
    {
      q: 'What should I write on a copy of my ID?',
      a: 'Say who it is for and why, with the date: "For bank account opening only, 10 Dec 2026". A copy marked like that is hard to reuse for anything else.',
    },
    {
      q: 'Can the watermark be removed later?',
      a: 'Not from the new file. The mark is drawn into the pixels. Keep your original if you need a clean copy.',
    },
    {
      q: 'Can I use my logo with a see-through background?',
      a: 'Yes. Use a PNG or WebP logo with transparency, and the photo shows through its empty parts.',
    },
  ],
  related: ['compress-image', 'resize-image', 'remove-photo-metadata'],
};

export default tool;
