import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'compress-image',
  name: 'Compress image',
  category: 'images',
  stamp: 'COMPRESSED',
  title: 'Compress JPG, PNG and WebP images, free and private | Desk',
  description:
    'Make JPG, PNG and WebP images smaller: pick a quality, or a size in KB such as 50 KB for a form. Free and without an account, up to 50 images at once. The images stay on your device.',
  lead: 'Make JPG, PNG and WebP images smaller, by quality or to a size in KB.',
  action: 'Compress images',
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
      id: 'mode',
      label: 'Compress by',
      default: 'quality',
      choices: [
        { value: 'quality', label: 'Quality' },
        { value: 'size', label: 'Size in KB' },
      ],
    },
    { type: 'number', id: 'quality', label: 'Quality', min: 10, max: 95, step: 1, default: 75, unit: '%', slider: true, showIf: { option: 'mode', value: 'quality' } },
    { type: 'number', id: 'targetKb', label: 'Largest size per image', min: 5, max: 50_000, step: 1, default: 100, unit: 'KB', showIf: { option: 'mode', value: 'size' } },
    { type: 'checkbox', id: 'allowShrink', label: 'Make the picture smaller in pixels if needed', default: true, showIf: { option: 'mode', value: 'size' } },
    {
      type: 'select',
      id: 'format',
      label: 'Save as',
      default: 'same',
      choices: [
        { value: 'same', label: 'Same type as the original' },
        { value: 'jpeg', label: 'JPG' },
        { value: 'webp', label: 'WebP' },
      ],
    },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP images (up to 50) or drop them on the box.',
    'Pick Quality and move the slider (75% suits most photos). Or pick Size in KB and type the largest size you need: 50 when the form says "under 50 KB".',
    'Press Compress images, then download each image, or all of them as one ZIP.',
  ],
  whatHappens: [
    'JPG images are saved again with the MozJPEG encoder and WebP images with the WebP encoder, at the quality you choose. Lower quality means a smaller file and softer detail.',
    'PNG images stay pixel for pixel the same. A lossless PNG optimiser stores them in fewer bytes. To make a PNG photo much smaller, save it as JPG or WebP.',
    'With Size in KB, Desk looks for the highest quality that fits. If even low quality is too big, it also makes the picture smaller in pixels, unless you turn that off.',
    'An image never comes back bigger: if Desk cannot make it smaller, you get the original. Animated images are given back unchanged.',
    'Location, camera details and other hidden data in JPG and WebP files are left out of the new file. Photos are turned the right way up first.',
  ],
  privacyNote: 'The images are read and compressed by code running in this tab, on your device, so this works with private photos and documents, and offline once the page has loaded.',
  questions: [
    {
      q: 'How do I make a photo under 50 KB or 20 KB for a form?',
      a: 'Pick Size in KB and type 50 (or 20). Keep "Make the picture smaller in pixels if needed" turned on. A phone photo usually has to lose pixels to get that small.',
    },
    {
      q: 'Which quality should I pick?',
      a: '75% looks the same as the original for most photos, in a much smaller file. Go lower for a smaller file, or higher if you see blocky patches.',
    },
    {
      q: 'Why did my PNG get only a little smaller?',
      a: 'PNG keeps every pixel exactly, which limits how small it can get. Screenshots shrink well, but photos stay large. Choose JPG or WebP under "Save as" for a much smaller file.',
    },
    {
      q: 'What happens to transparent parts when I save a PNG as JPG?',
      a: 'They become white, because JPG has no transparency. Choose WebP to keep them see-through.',
    },
    {
      q: 'Can I compress HEIC photos from an iPhone?',
      a: 'Desk cannot open HEIC yet. On an iPhone, turn on Settings, Camera, Formats, Most Compatible, and new photos are saved as JPG.',
    },
  ],
  related: [],
};

export default tool;
