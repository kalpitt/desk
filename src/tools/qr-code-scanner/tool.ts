import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'qr-code-scanner',
  name: 'QR code scanner',
  category: 'converters',
  stamp: 'SCANNED',
  title: 'QR code scanner: read a QR code with your camera or from a picture | Desk',
  description:
    'Read a QR code with your camera, or from a photo or screenshot, and see what it contains before you open anything. Links are never opened for you. Free, and nothing leaves your device.',
  lead: 'Read a QR code with your camera or from a photo, and see what it contains before you open anything.',
  action: 'Scan for QR codes',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: true,
    maxFiles: 20,
    maxFileBytes: 30_000_000,
    maxTotalBytes: 200_000_000,
    // Not read on the page: the worker reads and decodes one picture at a time.
    lazy: true,
    camera: true,
  },
  options: [],
  timeoutMs: 60_000,
  howTo: [
    'Press Use the camera and point it at the code. Desk reads it as soon as it is sharp, and the camera stops.',
    'Or choose a photo or screenshot with a QR code in it (up to 20 at once), and press Scan for QR codes.',
    'Read it first. A link is shown as text and never opened, so you can check where it goes.',
  ],
  whatHappens: [
    'The picture is decoded by your browser and searched for QR codes, turned or at an angle, up to 20 in one picture.',
    'With the camera, Desk checks a few frames a second on your device and doesn\'t record video. The frame with the code is kept as the picture, so you can see what was read, and the camera turns off.',
    'Each code says what kind of thing it contains: a link, Wi-Fi details, a contact card, a UPI payment request or plain text.',
    'Fake QR codes stuck over real ones are a common scam. Seeing the link before opening it is the safest way to scan.',
  ],
  privacyNote: 'The camera and pictures are read by code running in this tab, on your device. Desk uploads none of it and does not visit links in a code.',
  questions: [
    {
      q: 'Why does it say no QR code was found?',
      a: 'The code may be blurred, cut off at the edge or too small. Take a closer, sharper photo with the whole code and its light border in it.',
    },
    {
      q: 'Can I scan a UPI QR code here?',
      a: 'Yes. Desk shows the payee details in the code but cannot pay. Scanning a code never receives money: anyone who says you must scan to get paid is a scammer.',
    },
  ],
  related: ['qr-code-generator'],
};

export default tool;
