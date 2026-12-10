import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'convert-to-webp',
  name: 'Convert to WebP',
  category: 'images',
  stamp: 'CONVERTED',
  title: 'Convert JPG and PNG to WebP, free and private | Desk',
  description:
    'Turn JPG and PNG images into WebP for faster websites, and see how much smaller each one gets. Quality slider, transparency kept, up to 50 images at once. Free, and the images stay on your device.',
  lead: 'Turn JPG and PNG images into smaller WebP files for the web.',
  action: 'Convert to WebP',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [{ type: 'number', id: 'quality', label: 'Quality', min: 10, max: 100, step: 1, default: 80, unit: '%', slider: true }],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose JPG or PNG images (up to 50) or drop them on the box.',
    'Set the quality. 80% suits most websites. Go higher for artwork with fine detail.',
    'Press Convert to WebP. Each download shows its new size next to the old one.',
  ],
  whatHappens: [
    'Your browser opens each image, and the WebP encoder from Google saves it at the quality you set.',
    'WebP stores transparency, so the see-through parts of a PNG are still see-through in the new file.',
    'Photos usually come out a quarter to a half smaller than a JPG of the same look. The page shows the size before and after for every file.',
    'An animated PNG becomes a still WebP of its first frame.',
  ],
  privacyNote: 'Images are converted by code running in this tab, on your device, so unreleased designs and private photos stay with you.',
  questions: [
    {
      q: 'Why use WebP?',
      a: 'WebP images are smaller than JPG and PNG at the same look, so web pages load faster and use less mobile data. All current browsers show WebP.',
    },
    {
      q: 'Can every app open WebP?',
      a: 'Browsers can, and most phones and newer image editors too. Some older software and upload forms still want JPG. For those, use WebP to JPG.',
    },
    {
      q: 'Can I convert to AVIF instead?',
      a: 'Desk cannot save AVIF files at the moment. AVIF output will come once a safe, up-to-date AVIF encoder is part of the site.',
    },
  ],
  related: ['compress-image', 'webp-to-jpg'],
};

export default tool;
