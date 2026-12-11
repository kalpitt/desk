import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'remove-duplicate-lines',
  name: 'Remove duplicate lines',
  category: 'text',
  stamp: 'DEDUPED',
  title: 'Remove duplicate lines from a list, free and private | Desk',
  description:
    'Remove repeated lines from a list of names, emails or numbers and keep the first of each, in the original order. Shows how many lines were removed. Free, and the list stays on your device.',
  lead: 'Remove repeated lines from a list and keep the first of each, in order.',
  action: 'Remove duplicates',
  input: { kind: 'text', label: 'Your list, one item per line', maxChars: 2_000_000, live: true },
  options: [
    { type: 'checkbox', id: 'caseSensitive', label: 'Treat capital and small letters as different', default: true },
    { type: 'checkbox', id: 'ignoreEdgeSpaces', label: 'Ignore spaces at the start and end of lines', default: true },
    { type: 'checkbox', id: 'removeEmpty', label: 'Remove empty lines', default: true },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Paste your list with one item on each line, such as email addresses or roll numbers copied from a spreadsheet column.',
    'Read the list without repeats under the box, with how many lines were removed.',
    'Press Copy text and paste it back into your spreadsheet or document, or download it as a .txt file.',
  ],
  whatHappens: [
    'The first time a line appears, it is kept. Every later copy of it is removed. The order of the kept lines does not change.',
    'With capital letters treated as different, "Apple" and "apple" both stay. Turn it off to keep only the first of them.',
    'With edge spaces ignored, "asha@example.com" and the same address with a space at the end count as the same line. The kept line is left exactly as it was typed.',
    'Letters with accents count as the same however they were typed, so two copies of "café" are always caught. Hindi, ₹ and emoji are compared exactly.',
  ],
  privacyNote: 'The list is checked by code running in this tab, on your device. Lists of names, phone numbers or emails are not sent or saved anywhere.',
  questions: [
    {
      q: 'Will it change the order of my list?',
      a: 'No. The lines you keep stay in the order they were in. To sort the list as well, use Sort lines afterwards.',
    },
    {
      q: 'How do I remove duplicates from an Excel or Google Sheets column?',
      a: 'Copy the column, paste it here, then copy the result and paste it back into the sheet. Each cell becomes one line and goes back into its own cell.',
    },
    {
      q: 'How many lines can it handle?',
      a: 'Up to 2,000,000 characters, which is around 80,000 email addresses. It takes well under a second on a laptop.',
    },
  ],
  related: ['word-counter', 'remove-line-breaks'],
};

export default tool;
