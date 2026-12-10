import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'webp-to-jpg',
  name: 'WebP to JPG',
  category: 'images',
  stamp: 'CONVERTED',
  title: 'Convert WebP to JPG, free and private | Desk',
  description:
    'Turn WebP images into JPG files that every app and form accepts. Up to 50 at once, with a quality setting and your choice of background for see-through parts. Free, no account, and the images stay on your device.',
  lead: 'Turn WebP images into JPG files that every app and form accepts.',
  action: 'Convert to JPG',
  input: {
    kind: 'files',
    accepts: ['webp'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    { type: 'number', id: 'quality', label: 'Quality', min: 10, max: 100, step: 1, default: 90, unit: '%', slider: true },
    { type: 'color', id: 'background', label: 'Background for see-through parts', default: '#ffffff' },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose WebP images (up to 50) or drop them on the box.',
    'Leave the quality at 90% unless you need a smaller file. If your images have see-through parts, pick the colour to put behind them.',
    'Press Convert to JPG, then download each image, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Each WebP image is opened by your browser and saved again as a JPG with the MozJPEG encoder, at the quality you choose.',
    'JPG cannot store transparency, so see-through parts are filled with the background colour you pick. White is the default.',
    'An animated WebP becomes a still JPG of its first frame.',
    'The new file keeps the picture size in pixels. Hidden data such as location is left out.',
  ],
  privacyNote: 'The images are opened and converted by code running in this tab, on your device, so this works with private photos and offline once the page has loaded.',
  questions: [
    {
      q: 'Why do websites save images as WebP?',
      a: 'WebP files are smaller than JPG at the same quality, so pages load faster. Some apps, printers and upload forms still only take JPG, which is when you need to convert.',
    },
    {
      q: 'Will the JPG look worse than the WebP?',
      a: 'At 90% you should not see a difference. JPG files are usually a bit bigger than WebP for the same look.',
    },
    {
      q: 'What happens to a transparent logo?',
      a: 'JPG has no transparency. The see-through parts get the background colour you pick. To keep them see-through, use WebP to PNG instead.',
    },
  ],
  related: ['compress-image'],
};

export default tool;
