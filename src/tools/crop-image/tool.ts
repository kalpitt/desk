import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'crop-image',
  name: 'Crop image',
  category: 'images',
  stamp: 'CROPPED',
  title: 'Crop a photo to any size or aspect ratio, free and private | Desk',
  description:
    'Crop JPG, PNG and WebP pictures by dragging a box or typing exact pixels. Square, 4:3, 16:9 and passport photo proportions. Free, no account, and the picture stays on your device.',
  lead: 'Cut a picture down to the part you want, by dragging a box or typing exact pixels.',
  action: 'Crop',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 50_000_000,
  },
  options: [
    {
      type: 'select',
      id: 'ratio',
      label: 'Aspect ratio',
      default: 'free',
      choices: [
        { value: 'free', label: 'Free, any proportions' },
        { value: '1:1', label: 'Square (1:1), also for US passport photos' },
        { value: '4:3', label: 'Landscape 4:3' },
        { value: '3:4', label: 'Portrait 3:4' },
        { value: '16:9', label: 'Wide 16:9' },
        { value: '9:16', label: 'Tall 9:16, for phone screens and stories' },
        { value: '35:45', label: 'Passport photo, India (35 × 45 mm)' },
      ],
    },
    { type: 'region', id: 'area', label: 'Area to keep', ratio: 'ratio' },
  ],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose a JPG, PNG or WebP picture.',
    'Pick an aspect ratio if you need one, then drag the box or its corners. You can also type the position and size in pixels.',
    'Press Crop and download the picture.',
  ],
  whatHappens: [
    'Only the area inside the box is kept. Its pixels are copied exactly, with nothing stretched or resized.',
    'The picture keeps its format. PNG and lossless WebP pictures lose nothing. JPG photos are saved again at high quality (92).',
    'Phone photos that show the right way up are cropped the way you see them, even when the camera stored them sideways.',
    'The passport choice sets only the proportions (35 by 45). Check the size your form asks for, in pixels or kilobytes, and use Resize image or Compress image after cropping if needed.',
  ],
  privacyNote: 'The picture is cropped by code running in this tab, on your device. It is not uploaded anywhere, including to Desk.',
  questions: [
    {
      q: 'Can I crop to an exact size in pixels?',
      a: 'Yes. Type the width and height in the number boxes under the picture, then move the box to the part you want.',
    },
    {
      q: 'Does cropping lower the quality?',
      a: 'PNG and lossless WebP pictures keep every pixel. JPG photos are saved again at quality 92, which is very hard to tell apart from the original.',
    },
    {
      q: 'Can I crop several pictures at once?',
      a: 'Desk crops one picture at a time, because each picture usually needs its own box.',
    },
  ],
  related: ['resize-image', 'rotate-image', 'compress-image'],
};

export default tool;
