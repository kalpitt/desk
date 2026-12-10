import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'remove-photo-metadata',
  name: 'Remove photo metadata',
  category: 'security',
  stamp: 'CLEANED',
  title: 'Remove location and EXIF data from photos, free and private | Desk',
  description:
    'See and remove the hidden data in JPG, PNG and WebP photos: GPS location, camera, serial number and date. The picture itself is not changed. Up to 50 at once, free, and the photos stay on your device.',
  lead: 'See and remove hidden location, camera and date data from photos.',
  action: 'Remove hidden data',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: true,
    maxFiles: 50,
    maxFileBytes: 50_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose JPG, PNG or WebP photos (up to 50) or drop them on the box.',
    'Press Remove hidden data. Desk lists what it found in each photo, such as the place it was taken.',
    'Download the cleaned photos, or all of them as one ZIP, and share those instead of the originals.',
  ],
  whatHappens: [
    'Desk reads the EXIF block of each photo and shows the location, camera, serial number, date, software and owner it holds.',
    'The new file has no EXIF, XMP, IPTC, comments or text notes. Extra pictures stored after the main one, such as depth maps, are left out too.',
    'The picture data is copied byte for byte: no pixel changes and nothing is compressed again.',
    'Only the orientation setting is kept, so phone photos still show the right way up.',
  ],
  privacyNote: 'Photos are read and cleaned by code running in this tab, on your device. The location in them is never sent anywhere, including to Desk.',
  questions: [
    {
      q: 'Can a photo really show where I live?',
      a: 'Yes. Phones often save the exact GPS position in each photo. Anyone with the original file can read it and see the place on a map.',
    },
    {
      q: 'Do messaging apps remove it for me?',
      a: 'Some do when they shrink a photo. A photo sent as an original file keeps everything, so clean it here first.',
    },
    {
      q: 'Will the photo look different?',
      a: 'No. Desk leaves the picture data exactly as it was and drops only the hidden blocks around it, so quality and size in pixels stay the same.',
    },
  ],
  related: ['compress-image'],
};

export default tool;
