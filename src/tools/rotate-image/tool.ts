import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'rotate-image',
  name: 'Rotate and flip image',
  category: 'images',
  stamp: 'ROTATED',
  title: 'Rotate or flip a photo without losing quality, free and private | Desk',
  description:
    'Turn JPG, PNG and WebP pictures a quarter or half turn, mirror them, or fix sideways phone photos. JPG photos keep full quality. Up to 50 at once, free, and the pictures stay on your device.',
  lead: 'Turn or mirror pictures, and fix photos that show sideways.',
  action: 'Rotate',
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
      id: 'turn',
      label: 'Turn',
      default: 'cw',
      choices: [
        { value: 'cw', label: 'A quarter turn clockwise' },
        { value: 'ccw', label: 'A quarter turn anticlockwise' },
        { value: 'half', label: 'Upside down (half turn)' },
        { value: 'mirror', label: 'Mirror, left to right' },
        { value: 'flip', label: 'Flip, top to bottom' },
        { value: 'upright', label: 'No turn, only fix photos that show sideways in some apps' },
      ],
    },
    {
      type: 'select',
      id: 'jpg',
      label: 'JPG photos',
      default: 'quality',
      choices: [
        { value: 'quality', label: 'Keep full quality (change the turn setting)' },
        { value: 'pixels', label: 'Turn the pixels too (saved again at high quality)' },
      ],
    },
  ],
  timeoutMs: 180_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP pictures (up to 50) or drop them on the box.',
    'Pick a turn or a mirror. For a phone photo that shows sideways on one website but not on your phone, pick the last choice.',
    'Press Rotate, then download each picture, or all of them as one ZIP.',
  ],
  whatHappens: [
    'JPG photos are turned by changing the turn setting stored in the photo. Desk leaves the picture data as it is, so quality and size stay the same.',
    'Some websites and older apps ignore that setting. "Turn the pixels too" moves the pixels and saves the photo again at quality 92, which looks the same to the eye.',
    'PNG pictures and lossless WebP are saved again without loss. Only pixels that are partly see-through can shift by a shade, because the browser rounds them.',
    'The last choice applies the photo\'s own turn setting to its pixels, so it shows upright everywhere, including forms that ignore the setting.',
  ],
  privacyNote: 'Pictures are turned by code running in this tab, on your device, and are never sent anywhere.',
  questions: [
    {
      q: 'Why does my photo show sideways on a website but not on my phone?',
      a: 'Phones save photos as the sensor saw them and add a setting that says which way is up. Some websites ignore it. Pick "No turn, only fix photos that show sideways" and upload the new file.',
    },
    {
      q: 'Does turning a JPG lose quality?',
      a: 'Not here, with the default choice. Desk changes only the turn setting, so the picture data is copied byte for byte.',
    },
    {
      q: 'Can I turn many photos at once?',
      a: 'Yes, up to 50. They all get the same turn, and you can download them together as one ZIP.',
    },
  ],
  related: ['resize-image', 'compress-image', 'remove-photo-metadata'],
};

export default tool;
