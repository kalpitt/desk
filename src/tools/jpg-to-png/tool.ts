import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'jpg-to-png',
  name: 'JPG to PNG',
  category: 'images',
  stamp: 'CONVERTED',
  title: 'Convert JPG to PNG, lossless, free and private | Desk',
  description:
    'Convert JPG photos to PNG files with no further loss of quality. Up to 50 at once, turned the right way up, free and without an account. The photos stay on your device.',
  lead: 'Convert JPG photos to PNG files with no further loss of quality.',
  action: 'Convert to PNG',
  input: {
    kind: 'files',
    accepts: ['jpeg'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose JPG photos (up to 50) or drop them on the box.',
    'Press Convert to PNG, then download each picture, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Your browser decodes each JPG, and Desk writes every pixel into a lossless PNG file.',
    'Phone photos are turned the right way up first, using the orientation the camera saved.',
    'Expect a bigger file: a PNG photo is often five to ten times the size of the JPG.',
    'Location, camera model and other hidden details are not copied into the PNG.',
  ],
  privacyNote: 'Each photo is decoded and saved as PNG by code running in this tab, on your device, so nobody else sees your private photos, and it works offline once the page has loaded.',
  questions: [
    {
      q: 'Does converting to PNG improve the quality?',
      a: 'No. Detail the JPG already lost cannot come back. What PNG gives you is a copy that loses nothing more when you edit and save it again.',
    },
    {
      q: 'Why is the PNG so much bigger?',
      a: 'JPG drops detail you cannot see to save space. PNG stores every pixel exactly. Desk still squeezes the PNG with a lossless optimiser.',
    },
    {
      q: 'Can I get a transparent background?',
      a: 'Not by converting. A JPG has no transparency to keep, so the PNG has a solid background too.',
    },
  ],
  related: ['png-to-jpg', 'compress-image'],
};

export default tool;
