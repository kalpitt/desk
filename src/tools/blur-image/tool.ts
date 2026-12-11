import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'blur-image',
  name: 'Blur or pixelate part of an image',
  category: 'images',
  stamp: 'HIDDEN',
  title: 'Blur or pixelate faces, number plates and numbers in a photo, free and private | Desk',
  description:
    'Hide a face, a number plate or an account number in a JPG, PNG or WebP picture: drag a box over it and pick pixelate, blur or a black box. The hidden part is replaced in the saved picture. Free, no account, and the picture stays on your device.',
  lead: 'Hide a face, a number plate or an account number before you share a picture.',
  action: 'Hide area',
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
      id: 'style',
      label: 'How to hide it',
      default: 'black',
      choices: [
        { value: 'black', label: 'Black box, safest for numbers and text' },
        { value: 'pixelate', label: 'Pixelate, in large squares' },
        { value: 'blur', label: 'Blur, strongly' },
      ],
    },
    { type: 'region', id: 'area', label: 'Area to hide' },
  ],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose a JPG, PNG or WebP picture.',
    'Drag the box or its corners over the part to hide. You can also type its position and size in pixels.',
    'Keep the black box, or pick pixelate or blur, then press Hide area and download the picture.',
    'To hide a second area, choose the downloaded picture and do it again.',
  ],
  whatHappens: [
    'The pixels inside the box are replaced in the picture itself. It is not a layer on top, so nobody can lift it off.',
    'Pixelate turns the area into about five large squares across its short side. Blur smears it with a strong blur.',
    'For account numbers, card numbers and other text, pick the black box. With small text, large squares or a blur can sometimes be guessed back.',
    'The photo details stored in the file (place, camera, date, and a small copy of the photo some cameras add) are left out of the new file.',
    'The picture keeps its format. PNG and lossless WebP lose nothing outside the box. JPG photos are saved again at high quality (92).',
  ],
  privacyNote: 'The picture is changed by code running in this tab, on your device. It is not uploaded anywhere, including to Desk.',
  questions: [
    {
      q: 'Can someone undo the blur?',
      a: 'The old pixels are not in the new file, so there is nothing to lift off. But a weak blur over small text can sometimes be read or guessed. For numbers and text, use the black box.',
    },
    {
      q: 'Can I hide several faces at once?',
      a: 'One box at a time for now. Hide the first, choose the downloaded picture, and hide the next.',
    },
    {
      q: 'Is the original photo still inside the file?',
      a: 'No. Desk saves a new picture from the changed pixels only. Camera details and the small preview copy some phones store are not carried over either.',
    },
  ],
  related: ['crop-image', 'remove-photo-metadata', 'watermark-image'],
};

export default tool;
