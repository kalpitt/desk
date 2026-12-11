import type { ToolDefinition } from '../../shell/types.ts';
import { LIMITS } from './zipper.ts';

const tool: ToolDefinition = {
  slug: 'create-zip',
  name: 'Create ZIP',
  category: 'converters',
  stamp: 'ZIPPED',
  title: 'Make a ZIP file from files or a whole folder, free and private | Desk',
  description:
    'Put files or whole folders into one ZIP file, up to 2 GB, with folders and Hindi names kept. Free, no account, and your files stay on your device.',
  lead: 'Put files or a whole folder into one ZIP file, ready to send or keep.',
  action: 'Make ZIP',
  input: {
    kind: 'files',
    accepts: ['any'],
    multiple: true,
    folders: true,
    allowEmpty: true,
    lazy: true,
    maxFiles: LIMITS.maxFiles,
    maxFileBytes: LIMITS.maxTotalBytes,
    maxTotalBytes: LIMITS.maxTotalBytes,
  },
  options: [
    {
      type: 'select',
      id: 'mode',
      label: 'Packing',
      choices: [
        { value: 'normal', label: 'Smaller ZIP (packs files that shrink)' },
        { value: 'store', label: 'Faster (stores every file as it is)' },
      ],
      default: 'normal',
    },
  ],
  timeoutMs: 600_000,
  preview: false,
  howTo: [
    'Choose files, choose a folder, or drop either on the box. You can add more before you start.',
    'Press Make ZIP.',
    'Download the ZIP. A whole folder gives a ZIP named after it.',
  ],
  whatHappens: [
    'Folders inside a chosen folder are kept. The ZIP opens to the same layout, without any empty folders.',
    'Desk test-packs the start of each file. Text, documents and spreadsheets are packed smaller. Photos, videos and other ZIP files barely shrink, so they are stored as they are, which is much faster.',
    'Names are saved in UTF-8, so Hindi and other non-English names come out right in the unzip tools built into Windows, Mac and phones.',
    'A file whose name is already taken in the same folder gets a number, such as notes (2).txt.',
    'The ZIP is built in pieces, so a ZIP of up to 2 GB never has to fit in memory at once.',
  ],
  privacyNote: 'The ZIP is made by code running in this tab, on your device. Your files are not sent anywhere, including to Desk.',
  questions: [
    {
      q: 'Can I add a password to the ZIP?',
      a: 'No. Locked ZIP files open differently in each program, and the old kind of lock is easy to break. To lock a document, use Protect PDF.',
    },
    {
      q: 'Why is my ZIP about the same size as the files?',
      a: 'Photos, videos and most PDFs are already packed by the program that made them. Packing them again saves almost nothing, so Desk stores them as they are.',
    },
    {
      q: 'Is there a limit?',
      a: 'Up to 10,000 files and 2 GB in total. That keeps the ZIP in the standard format every unzip tool opens, and within what a browser can build safely.',
    },
  ],
  related: ['extract-zip', 'compress-image'],
};

export default tool;
