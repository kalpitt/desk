import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'sign-pdf',
  name: 'Sign PDF',
  category: 'pdf',
  stamp: 'SIGNED',
  title: 'Sign a PDF: draw, type or upload your signature, free and private | Desk',
  description:
    'Put your signature on a PDF. Draw it with a finger or mouse, type your name in a handwriting style, or use a photo. Then drag it into place on any page. Free, no account, and the file stays on your device.',
  lead: 'Draw, type or upload your signature and place it on a PDF page.',
  action: 'Sign PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 100_000_000,
  },
  options: [
    { type: 'signature', id: 'signature', label: 'Your signature' },
    { type: 'number', id: 'page', label: 'Page to sign', min: 1, max: 100_000, step: 1, default: 1 },
    { type: 'region', id: 'area', label: 'Where it goes', source: 'preview', page: 'page', initial: [0.55, 0.78, 0.35, 0.12] },
  ],
  timeoutMs: 120_000,
  preview: true,
  howTo: [
    'Choose a PDF. Its first page appears under Where it goes.',
    'Draw your signature in the box, or pick Type and write your name, or pick Picture and choose a photo of your signature.',
    'Type the page number to sign, then drag the box or its corners to where the signature goes. It fills the box without being stretched.',
    'Press Sign PDF, then download the file.',
  ],
  whatHappens: [
    'Desk adds a picture of your signature to the page, on top of what is there. The rest of the file is not changed.',
    'This is a picture of a signature, like signing a printout and scanning it. It is not a certified digital signature, so it does not prove who signed or show later changes.',
    'With a photo of a signature, the light paper around it is made clear and the page shows through. Turn that option off to keep the photo as it is.',
    'Typed signatures use a handwriting style that writes Hindi names in Devanagari too.',
  ],
  privacyNote: 'Your signature and the PDF stay in this tab, on your device. Desk does not upload them anywhere.',
  questions: [
    {
      q: 'Is this legally valid?',
      a: 'Many everyday forms accept a signature added like this, just as they accept a signed scan. Contracts that ask for a certified digital signature (with a certificate from an authority) need a different service.',
    },
    {
      q: 'Does Desk keep my signature for next time?',
      a: 'No. Desk has no accounts and does not store anything, so your signature is gone when you close the tab.',
    },
    {
      q: 'How do I sign on more than one page?',
      a: 'Sign one page, then choose the downloaded file and sign the next page.',
    },
  ],
  related: ['merge-pdf', 'protect-pdf', 'watermark-pdf'],
};

export default tool;
