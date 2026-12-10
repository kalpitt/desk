import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'png-to-jpg',
  name: 'PNG to JPG',
  category: 'images',
  stamp: 'CONVERTED',
  title: 'Convert PNG to JPG, free and private | Desk',
  description:
    'Save PNG images and screenshots as much smaller JPG files. Pick the quality and the colour behind transparent parts. Up to 50 at once, free, no account, and the images stay on your device.',
  lead: 'Save PNG images and screenshots as smaller JPG files.',
  action: 'Convert to JPG',
  input: {
    kind: 'files',
    accepts: ['png'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    { type: 'number', id: 'quality', label: 'Quality', min: 10, max: 100, step: 1, default: 90, unit: '%', slider: true },
    { type: 'color', id: 'background', label: 'Colour behind transparent parts', default: '#ffffff' },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose PNG images (up to 50) or drop them on the box.',
    'Move the quality slider: at 90% text looks crisp, and lower gives a smaller file. Pick a colour for transparent parts if white does not suit.',
    'Press Convert to JPG, then download each image, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Each PNG is opened by your browser and saved as a JPG with the MozJPEG encoder at the quality you set.',
    'Transparent parts are filled with the colour you pick, because JPG cannot store transparency.',
    'A PNG photo usually becomes several times smaller. Screenshots with sharp text shrink less, and look best at a high quality.',
    'An animated PNG becomes a still JPG of its first frame.',
  ],
  privacyNote: 'The PNG files are converted by code running in this tab, on your device, so screenshots of private chats or documents never go anywhere.',
  questions: [
    {
      q: 'Why convert PNG to JPG?',
      a: 'A photo saved as PNG can be ten times bigger than the same photo as JPG. Many upload forms also ask for JPG, or for a file under a size limit.',
    },
    {
      q: 'Which quality is best for screenshots?',
      a: 'Keep 90% or higher, so letters stay crisp. For photos, 75% to 85% gives a much smaller file that looks the same.',
    },
    {
      q: 'What happens to the transparent background?',
      a: 'It becomes white, or the colour you pick. JPG has no transparency. To keep it, leave the file as PNG or convert it to WebP.',
    },
  ],
  related: ['compress-image', 'webp-to-jpg'],
};

export default tool;
