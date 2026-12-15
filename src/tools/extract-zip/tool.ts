import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'extract-zip',
  name: 'Extract ZIP',
  category: 'converters',
  stamp: 'UNZIPPED',
  title: 'Open a ZIP file and download what is inside, free and private | Desk',
  description:
    'See every file inside a ZIP and download the ones you need, with their own names. Built-in limits stop ZIP bombs. Free, no account, and the ZIP stays on your device.',
  lead: 'See what is inside a ZIP file and take out the files you need.',
  action: 'Open ZIP',
  input: {
    kind: 'files',
    accepts: ['zip'],
    multiple: false,
    maxFiles: 1,
    maxFileBytes: 300_000_000,
    maxTotalBytes: 300_000_000,
    // Not read on the page: the worker reads the ZIP piece by piece, so it never sits whole in memory.
    lazy: true,
  },
  options: [],
  timeoutMs: 300_000,
  preview: false,
  howTo: [
    'Choose a ZIP file or drop it on the box.',
    'Press Open ZIP. Desk lists every file inside, with its folder and size.',
    'Download the files you need one by one.',
  ],
  whatHappens: [
    'Each file is saved under the name it has inside the ZIP. Files with the same name in different folders get a number, such as notes (2).txt.',
    'Folders are not made on your computer. The list shows which folder each file came from.',
    'Files the Mac adds by itself (the __MACOSX folder and .DS_Store) are left out.',
    'Desk reads the sizes in the ZIP before unpacking anything. If the files add up to more than 600 MB, it stops there. It also stops at a file that grows hundreds of times over when unpacked, which is how ZIP bombs fill up memory.',
    'Each file is checked against the checksum stored in the ZIP, so a damaged file is reported, not handed over broken.',
  ],
  privacyNote: 'The ZIP is opened by code running in this tab, on your device. Nothing inside it is sent anywhere, including to Desk.',
  questions: [
    {
      q: 'Can it open password-protected ZIP files?',
      a: 'No. Desk says so and stops. Open those with the program that made them, or with the password in your computer\'s own ZIP tool.',
    },
    {
      q: 'What is a ZIP bomb?',
      a: 'A small ZIP made to unpack into gigabytes of data and crash whatever opens it. Desk checks the sizes first and refuses those.',
    },
    {
      q: 'Can I open RAR or 7z files here?',
      a: 'No, only ZIP files. Desk checks the first bytes of the file, so a RAR or 7z file with a changed name gets a plain message.',
    },
  ],
  related: ['compress-image', 'merge-pdf'],
};

export default tool;
