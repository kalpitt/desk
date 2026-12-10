import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'unlock-pdf',
  name: 'Unlock PDF',
  category: 'security',
  stamp: 'UNLOCKED',
  title: 'Remove a password you know from a PDF, free and private | Desk',
  description:
    'Type the password of a protected PDF once and get a copy that opens without it. Desk never guesses passwords. Free, no account, and the file and password stay on your device.',
  lead: 'Remove the password from a PDF when you know it.',
  action: 'Unlock PDF',
  input: {
    kind: 'files',
    accepts: ['pdf'],
    multiple: true,
    maxFiles: 20,
    maxFileBytes: 100_000_000,
    maxTotalBytes: 300_000_000,
  },
  options: [{ type: 'text', id: 'password', label: 'The PDF\'s password', default: '', maxChars: 127, secret: true }],
  timeoutMs: 300_000,
  preview: false,
  howTo: [
    'Choose a password-protected PDF or drop it on the box. Several files work too, if they share one password.',
    'Type its password. Bank and payslip PDFs often use part of your name or date of birth, as the email that came with it explains.',
    'Press Unlock PDF, then download the copy that opens without a password.',
  ],
  whatHappens: [
    'Desk opens the file with your password and saves a copy with the encryption removed. Pages, text and pictures are copied unchanged.',
    'Leave the box empty for a PDF that opens without a password but blocks printing or copying. The copy has no such limits.',
    'A wrong password gets a plain message. Desk does not try other passwords, and cannot open a file whose password you do not know.',
  ],
  privacyNote: 'The PDF is unlocked by code running in this tab, on your device. The password and the file are never sent anywhere, including to Desk.',
  questions: [
    {
      q: 'I forgot the password. Can Desk open the file?',
      a: 'No. Desk only removes a password you type. Ask whoever sent the file, or check the email or letter that came with it.',
    },
    {
      q: 'Is the unlocked copy safe to keep?',
      a: 'Anyone who gets the copy can open it. Keep it on your own devices, and share the protected original instead when you can.',
    },
    {
      q: 'Is my original PDF changed?',
      a: 'No. Desk saves the same pages in a new file without the encryption, and leaves your original as it was.',
    },
  ],
  related: ['protect-pdf', 'merge-pdf'],
};

export default tool;
