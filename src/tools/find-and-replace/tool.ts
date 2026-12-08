import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'find-and-replace',
  name: 'Find and replace',
  category: 'text',
  stamp: 'REPLACED',
  title: 'Find and replace text online, with regular expressions | Desk',
  description:
    'Find a word or phrase in your text and replace every match at once. Match case, whole words only, or use a regular expression. Shows how many were replaced. Free, and the text stays on your device.',
  lead: 'Change every match of a word, phrase or regular expression at once.',
  action: 'Replace',
  input: { kind: 'text', label: 'Your text', maxChars: 2_000_000, live: true },
  options: [
    { type: 'text', id: 'find', label: 'Find', default: '', maxChars: 1_000 },
    { type: 'text', id: 'replace', label: 'Replace with', default: '', maxChars: 1_000 },
    { type: 'checkbox', id: 'caseSensitive', label: 'Match capital and small letters exactly', default: false },
    { type: 'checkbox', id: 'wholeWords', label: 'Whole words only', default: false },
    { type: 'checkbox', id: 'regex', label: 'Find is a regular expression', default: false },
  ],
  timeoutMs: 3_000,
  howTo: [
    'Paste your text in the box.',
    'Type what to find and what to put in its place. The changed text and the number of replacements appear under the box as you type.',
    'Press Copy text, or download the changed text as a .txt file.',
  ],
  whatHappens: [
    'Every match in the text is replaced, not only the first one. Leave "Replace with" empty to delete every match.',
    'Without "Match capital and small letters exactly", finding "desk" also finds "Desk" and "DESK".',
    'With "Whole words only", finding "cat" changes "cat" but leaves "category" alone. It works for Hindi words too, because it checks for letters and vowel signs on either side.',
    'Regular expressions use JavaScript rules with Unicode turned on. In "Replace with", $1 puts back the first group in brackets and $& the whole match. Without a regular expression, $1 is just the two characters $ and 1.',
    'A badly written regular expression can take far too long on some text. Each run stops after 3 seconds. The page never freezes.',
  ],
  privacyNote: 'The text is searched by code running in this tab, on your device. Desk does not send or save the text or what you search for.',
  questions: [
    {
      q: 'How do I remove a word everywhere?',
      a: 'Type the word in Find and leave "Replace with" empty. Turn on "Whole words only" so parts of longer words are not removed.',
    },
    {
      q: 'How do I swap first and last names?',
      a: 'Turn on regular expressions. Find (\\w+) (\\w+) and replace with $2 $1. "Jane Smith" becomes "Smith Jane".',
    },
    {
      q: 'Why did it stop and show a time limit message?',
      a: 'Some regular expressions, such as (a+)+$, try so many ways to match that they never finish. Desk stops the search after 3 seconds. Rewrite the pattern without nested repeats.',
    },
  ],
  related: ['case-converter', 'remove-line-breaks'],
};

export default tool;
