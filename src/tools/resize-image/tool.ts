import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'resize-image',
  name: 'Resize image',
  category: 'images',
  stamp: 'RESIZED',
  title: 'Resize images in pixels, percent or for a photo size, free and private | Desk',
  description:
    'Change the width and height of JPG, PNG and WebP images in pixels or by percentage. Ready-made photo sizes such as 35 × 45 mm, and an optional size limit in KB. Up to 50 at once, free, and the images stay on your device.',
  lead: 'Change the width and height of images, by pixels, percent or a ready-made size.',
  action: 'Resize images',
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
      id: 'by',
      label: 'Resize by',
      default: 'pixels',
      choices: [
        { value: 'pixels', label: 'Width and height' },
        { value: 'percent', label: 'Percentage' },
        { value: 'preset', label: 'Ready-made size' },
      ],
    },
    { type: 'number', id: 'width', label: 'Width', min: 1, max: 20_000, step: 1, default: 1200, unit: 'pixels', showIf: { option: 'by', value: 'pixels' } },
    { type: 'number', id: 'height', label: 'Height', min: 1, max: 20_000, step: 1, default: 1200, unit: 'pixels', showIf: { option: 'by', value: 'pixels' } },
    {
      type: 'select',
      id: 'fit',
      label: 'Shape',
      default: 'contain',
      showIf: { option: 'by', value: 'pixels' },
      choices: [
        { value: 'contain', label: 'Keep shape, fit inside the width and height' },
        { value: 'cover', label: 'Keep shape, fill exactly and trim the edges' },
        { value: 'stretch', label: 'Stretch to exactly this width and height' },
      ],
    },
    { type: 'number', id: 'percent', label: 'Percentage of the original', min: 1, max: 400, step: 1, default: 50, unit: '%', slider: true, showIf: { option: 'by', value: 'percent' } },
    {
      type: 'select',
      id: 'preset',
      label: 'Size',
      default: 'photo-35x45',
      showIf: { option: 'by', value: 'preset' },
      choices: [
        { value: 'photo-35x45', label: 'Photo 35 × 45 mm (413 × 531 pixels)' },
        { value: 'photo-2x2', label: 'Photo 2 × 2 inch (600 × 600 pixels)' },
        { value: 'square', label: 'Square post (1080 × 1080 pixels)' },
        { value: 'hd', label: 'HD, fits in 1280 × 720 pixels' },
        { value: 'full-hd', label: 'Full HD, fits in 1920 × 1080 pixels' },
      ],
    },
    {
      type: 'select',
      id: 'limit',
      label: 'File size',
      default: 'none',
      choices: [
        { value: 'none', label: 'Any size' },
        { value: 'kb', label: 'No bigger than a size in KB' },
      ],
    },
    { type: 'number', id: 'maxKb', label: 'Largest size per image', min: 5, max: 50_000, step: 1, default: 100, unit: 'KB', showIf: { option: 'limit', value: 'kb' } },
    {
      type: 'select',
      id: 'format',
      label: 'Save as',
      default: 'same',
      choices: [
        { value: 'same', label: 'Same type as the original' },
        { value: 'jpeg', label: 'JPG' },
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WebP' },
      ],
    },
  ],
  timeoutMs: 600_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP images (up to 50) or drop them on the box.',
    'Pick how to resize. Type a width and height, or use the percentage slider. Ready-made size offers photo sizes such as 35 × 45 mm.',
    'If a form sets a limit such as "under 50 KB", pick "No bigger than a size in KB" and type 50.',
    'Press Resize images, then download each image, or all of them as one ZIP.',
  ],
  whatHappens: [
    'Desk resizes with a high-quality filter that blends neighbouring pixels carefully, so edges and text look crisp in a smaller picture.',
    'With "fit inside", the whole picture is kept and one side may come out shorter than you typed. With "fill exactly", the picture fills the size and the edges that do not fit are cut off. The middle of the picture is what remains.',
    'Photo sizes are worked out at 300 dots per inch, the usual print resolution, and filled from the middle of the picture.',
    'JPG and WebP files are saved at 85% quality. With a size limit, Desk picks the highest quality that fits.',
    'Phone photos are turned the right way up first. Location and camera details are not copied into the new file.',
  ],
  privacyNote: 'The images are resized by code running in this tab, on your device, so ID photos and documents never leave it, and it works offline once the page has loaded.',
  questions: [
    {
      q: 'How do I make a passport-size photo?',
      a: 'Pick Ready-made size, then the photo size your form asks for. Desk fills those pixels from the middle of your photo, so start with one where your face is near the centre. Check the form for its exact rules on background and head size.',
    },
    {
      q: 'Will resizing make my picture blurry?',
      a: 'A smaller picture looks as crisp as the original. Making it bigger than the original cannot add detail, so it looks softer, the same as zooming in.',
    },
    {
      q: 'How do I resize to under 20 KB?',
      a: 'Pick a small size first, such as 400 pixels wide, and set the file size limit to 20 KB. Fewer pixels make it much easier to reach a small file size.',
    },
  ],
  related: ['compress-image'],
};

export default tool;
