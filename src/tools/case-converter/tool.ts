import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'case-converter',
  name: 'Case converter',
  category: 'text',
  stamp: 'CONVERTED',
  title: 'Case converter: upper, lower, title, camel and snake case | Desk',
  description:
    'Change text to UPPER CASE, lower case, Title Case or Sentence case, or to camel case, Pascal case, snake case and kebab case for code. Free, no account, and the text stays on your device.',
  lead: 'Change text to upper, lower, title or sentence case, or to camel case and snake case for code.',
  action: 'Convert case',
  input: { kind: 'text', label: 'Your text', maxChars: 1_000_000, live: true },
  options: [
    {
      type: 'select',
      id: 'to',
      label: 'Change to',
      default: 'upper',
      choices: [
        { value: 'upper', label: 'UPPER CASE' },
        { value: 'lower', label: 'lower case' },
        { value: 'title', label: 'Title Case' },
        { value: 'sentence', label: 'Sentence case' },
        { value: 'camel', label: 'camel case' },
        { value: 'pascal', label: 'Pascal case' },
        { value: 'snake', label: 'snake case' },
        { value: 'kebab', label: 'kebab case' },
        { value: 'constant', label: 'CONSTANT CASE' },
      ],
    },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Type or paste your text in the box.',
    'Pick a case under "Change to". The changed text appears under the box straight away.',
    'Press Copy text, or download it as a .txt file.',
  ],
  whatHappens: [
    'UPPER and lower case change every letter that has a case, in any language, including accented letters such as é and ß.',
    'Title Case capitalises the first letter of every word and lowers the rest. With Sentence case, every letter goes lower case, then the first letter of each sentence becomes a capital.',
    'Camel, Pascal, snake, kebab and constant case turn each line into one name for code, with capitals, _ or - between the words. Words are split at spaces, punctuation and changes of case, so "user ID list" and "user-id-list" give the same camel case name.',
    'In upper, lower, title and sentence case, Hindi, Chinese, digits, ₹ and emoji stay exactly as they are, since they have no capitals. The code cases keep only letters and digits: ₹, emoji and other symbols are left out of the name. Line breaks are kept.',
  ],
  privacyNote: 'The text is changed by code running in this tab, on your device. Desk does not send or save what you paste.',
  questions: [
    {
      q: 'Why did Title Case lower the letters in "NASA" or "iPhone"?',
      a: 'Title Case lowers every letter after the first in each word, which is how most titles are written. Fix names like NASA by hand after copying.',
    },
    {
      q: 'Does Title Case skip small words like "of" and "the"?',
      a: 'No. Style guides disagree on which small words to skip, so every word is capitalised. Lower the small words yourself if your style guide asks for it.',
    },
    {
      q: 'What happens to Hindi text?',
      a: 'Hindi has no capital letters, so it is left unchanged. In mixed text, only the English letters change.',
    },
  ],
  related: ['word-counter'],
};

export default tool;
