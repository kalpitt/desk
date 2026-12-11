import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'protect-pdf',
  name: 'Protect PDF',
  category: 'security',
  stamp: 'LOCKED',
  title: 'Add a password to a PDF with AES-256, free and private | Desk',
  description:
    'Lock a PDF with a password, using AES-256 encryption, so only people who know it can open the file. Free, no account, and neither the file nor the password leaves your device.',
  lead: 'Put a password on a PDF so only people who know it can open it.',
  action: 'Protect PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: true,
    maxFiles: 20,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [
    { type: 'text', id: 'password', label: 'Password', default: '', maxChars: 200, secret: true },
    { type: 'text', id: 'again', label: 'Type the password again', default: '', maxChars: 200, secret: true },
  ],
  timeoutMs: 300_000,
  preview: true,
  howTo: [
    'Choose a PDF, or several, or drop them on the box.',
    'Type a password twice. Write it down somewhere safe first, because Desk cannot get it back for you.',
    'Press Protect PDF, then download the locked file.',
  ],
  whatHappens: [
    'The whole file is encrypted with AES-256, the strongest method PDF readers support. Text, pictures and attachments can only be read with the password.',
    'Every common PDF reader asks for the password when the file opens: browsers, Adobe Acrobat, Preview on the Mac and phone apps.',
    'Anyone can still see the file name and how many pages the file has, so choose a name that does not give away what is inside.',
    'The password is used once, in this tab, and is never saved or sent anywhere.',
  ],
  privacyNote: 'The PDF is encrypted by code running in this tab, on your device. The password and the file are never sent anywhere, including to Desk.',
  questions: [
    {
      q: 'What if I forget the password?',
      a: 'Then the file cannot be opened by anyone, Desk included. Store the password in a password manager, or hold on to the original file without a password.',
    },
    {
      q: 'How strong a password do I need?',
      a: 'Long beats clever. Four or five random words, or 12 or more mixed characters, are far harder to guess than a name and a year.',
    },
    {
      q: 'How do I remove the password later?',
      a: 'Use Unlock PDF on Desk with the password. It saves a copy that opens without one.',
    },
  ],
  related: ['unlock-pdf', 'merge-pdf', 'remove-photo-metadata'],
};

export default tool;
