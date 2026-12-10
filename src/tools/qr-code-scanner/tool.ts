import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'qr-code-scanner',
  name: 'QR code scanner',
  category: 'converters',
  stamp: 'SCANNED',
  title: 'QR code scanner: read a QR code from a picture or screenshot | Desk',
  description:
    'Read the QR code in a photo or screenshot and see what it contains before you open anything. Links are never opened for you. Free, and the picture stays on your device.',
  lead: 'Read the QR code in a photo or screenshot, and see what it contains before you open anything.',
  action: 'Scan for QR codes',
  input: {
    kind: 'files',
    accepts: ['jpeg', 'png', 'webp'],
    multiple: true,
    maxFiles: 20,
    maxFileBytes: 30_000_000,
    maxTotalBytes: 200_000_000,
  },
  options: [],
  timeoutMs: 60_000,
  howTo: [
    'Choose a photo or screenshot with a QR code in it. You can choose up to 20 at once.',
    'Press Scan for QR codes. Desk lists every QR code it finds, with what each one contains.',
    'Read it first. A link is shown as text and never opened, so you can check where it goes.',
  ],
  whatHappens: [
    'The picture is decoded by your browser and searched for QR codes, turned or at an angle, up to 20 in one picture.',
    'Each code says what kind of thing it contains: a link, Wi-Fi details, a contact card, a UPI payment request or plain text.',
    'Fake QR codes stuck over real ones are a common scam. Seeing the link before opening it is the safest way to scan.',
  ],
  privacyNote: 'The picture is read by code running in this tab, on your device. It is not uploaded, and links in it are not visited.',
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
