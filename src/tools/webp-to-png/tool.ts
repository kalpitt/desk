import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'webp-to-png',
  name: 'WebP to PNG',
  category: 'images',
  stamp: 'CONVERTED',
  title: 'Convert WebP to PNG with transparency, free and private | Desk',
  description:
    'Turn WebP images into PNG files and keep see-through backgrounds see-through. Lossless, up to 50 images at once, free and without an account. The images stay on your device.',
  lead: 'Turn WebP images into PNG files, keeping see-through backgrounds.',
  action: 'Convert to PNG',
  input: {
    kind: 'files',
    accepts: ['webp'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose WebP images (up to 50) or drop them on the box.',
    'Press Convert to PNG, then download each image, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Your browser opens each WebP image, and Desk stores every pixel in a PNG file, exactly as it was decoded.',
    'PNG stores transparency, so a logo or sticker on a see-through background is still see-through after converting.',
    'PNG files are usually bigger than WebP, because PNG never throws detail away.',
    'An animated WebP becomes a still PNG of its first frame.',
  ],
  privacyNote: 'Each image is opened and converted by code running in this tab, on your device, so this works offline too once the page has loaded.',
  questions: [
    {
      q: 'Why is the PNG bigger than the WebP?',
      a: 'WebP photos are usually stored with lossy compression, which drops detail you cannot see. PNG keeps every pixel exactly, which takes more space. For a smaller file, use WebP to JPG.',
    },
    {
      q: 'Does the PNG look better than the WebP?',
      a: 'It looks exactly the same. Converting cannot bring back detail the WebP left out, but the PNG loses nothing more.',
    },
    {
      q: 'Is transparency kept?',
      a: 'Yes. PNG stores the transparency of every pixel, including the soft edges of a cut-out.',
    },
  ],
  related: ['webp-to-jpg', 'compress-image'],
};

export default tool;
