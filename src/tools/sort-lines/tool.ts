import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'sort-lines',
  name: 'Sort lines',
  category: 'text',
  stamp: 'SORTED',
  title: 'Sort lines alphabetically, by number or by length, free | Desk',
  description:
    'Sort a list A to Z, Z to A, by the numbers in it, in natural order (2 before 10) or by length. Hindi sorts in dictionary order. Free, no account, and the list stays on your device.',
  lead: 'Sort a list A to Z, by number, in natural order or by length.',
  action: 'Sort lines',
  input: { kind: 'text', label: 'Your list, one item per line', maxChars: 2_000_000, live: true },
  options: [
    {
      type: 'select',
      id: 'order',
      label: 'Sort',
      default: 'az',
      choices: [
        { value: 'az', label: 'A to Z' },
        { value: 'za', label: 'Z to A' },
        { value: 'natural', label: 'Natural order (2 before 10)' },
        { value: 'numberAsc', label: 'By number, smallest first' },
        { value: 'numberDesc', label: 'By number, largest first' },
        { value: 'shortest', label: 'Shortest line first' },
        { value: 'longest', label: 'Longest line first' },
        { value: 'reverse', label: 'Reverse the order' },
      ],
    },
    { type: 'checkbox', id: 'caseSensitive', label: 'Put capital letters before small ones', default: false },
    { type: 'checkbox', id: 'removeEmpty', label: 'Remove empty lines', default: true },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Paste your list with one item on each line, such as names, file names or prices.',
    'Pick how to sort. The sorted list appears under the box and changes when you pick another order.',
    'Press Copy text, or download the list as a .txt file.',
  ],
  whatHappens: [
    'A to Z uses the alphabet rules for Hindi and English, so "अ" comes before "क", and "é" sorts next to "e" instead of after "z". In a mixed list, English lines come first, then Hindi.',
    'Natural order reads numbers inside the text as numbers, so "file 2" comes before "file 10". Plain A to Z puts "file 10" first, because 1 comes before 2.',
    'By number sorts by the first number in each line, including minus signs, decimals and commas such as ₹1,00,000. Lines without a number go to the end.',
    'Length counts characters as you see them, so a Hindi letter with a vowel sign counts as one. Lines that tie keep their original order in every sort.',
  ],
  privacyNote: 'The list is sorted by code running in this tab, on your device. Desk does not send or save what you paste.',
  questions: [
    {
      q: 'Why does "10" come before "2" in A to Z?',
      a: 'A to Z compares text one character at a time, and "1" comes before "2". Choose Natural order or By number to sort 2 before 10.',
    },
    {
      q: 'Can it sort a list of Hindi names?',
      a: 'Yes. Hindi names are sorted in the order of the Hindi alphabet, the same order a Hindi dictionary uses. English names in the same list come first, sorted A to Z.',
    },
    {
      q: 'How do I sort and remove duplicates?',
      a: 'Sort the list here, then paste the result into Remove duplicate lines. Duplicates do not need to be next to each other to be removed.',
    },
  ],
  related: ['remove-duplicate-lines', 'case-converter'],
};

export default tool;
