import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'remove-line-breaks',
  name: 'Remove line breaks',
  category: 'text',
  stamp: 'CLEANED',
  title: 'Remove line breaks and extra spaces from text, free | Desk',
  description:
    'Join broken lines from a PDF or an email into clean paragraphs, remove extra spaces and keep paragraph breaks if you want. Free, no account, and the text stays on your device.',
  lead: 'Join broken lines into clean paragraphs and remove extra spaces.',
  action: 'Remove line breaks',
  input: { kind: 'text', label: 'Your text', maxChars: 1_000_000, live: true },
  options: [
    { type: 'checkbox', id: 'keepParagraphs', label: 'Keep paragraph breaks (blank lines)', default: true },
    { type: 'checkbox', id: 'collapseSpaces', label: 'Remove extra spaces and tabs', default: true },
    { type: 'checkbox', id: 'joinHyphens', label: 'Join words split with a hyphen at the end of a line', default: false },
    {
      type: 'select',
      id: 'joinWith',
      label: 'Put in place of each line break',
      default: 'space',
      choices: [
        { value: 'space', label: 'A space' },
        { value: 'nothing', label: 'Nothing (for Chinese, Japanese or Thai)' },
      ],
    },
  ],
  timeoutMs: 10_000,
  howTo: [
    'Paste the text with broken lines, such as text copied from a PDF, an old email or a subtitle file.',
    'Choose whether to keep blank lines between paragraphs. The clean text appears under the box as you type or change an option.',
    'Press Copy text, or download it as a .txt file.',
  ],
  whatHappens: [
    'Every line break inside a paragraph becomes a space. The lines join into one flowing paragraph.',
    'With "Keep paragraph breaks" on, a blank line still separates paragraphs. Several blank lines in a row become one.',
    'With "Remove extra spaces" on, runs of spaces and tabs become one space, and spaces at the start and end of each paragraph are removed.',
    'Text copied from a PDF often splits a word such as "example" into "exam-" at the end of one line and the rest on the next. Turn on hyphen joining to put them back together. It only joins when the next line starts with a small letter, so "Hindi-" followed by "English" stays as it is.',
    'Hindi, ₹, emoji and every other character are left unchanged.',
  ],
  privacyNote: 'The text is cleaned by code running in this tab, on your device. Desk does not send or save what you paste.',
  questions: [
    {
      q: 'Why does text copied from a PDF have a line break after every line?',
      a: 'A PDF stores each line of a page on its own, without knowing which lines form a paragraph. Copying keeps those breaks. This tool joins them again.',
    },
    {
      q: 'How do I remove all line breaks, including between paragraphs?',
      a: 'Turn off "Keep paragraph breaks". All the text then joins into one long paragraph.',
    },
    {
      q: 'Why are words in my Chinese text separated by spaces now?',
      a: 'Chinese, Japanese and Thai do not put spaces between words. Choose "Nothing" in place of each line break, and the lines join without a gap.',
    },
  ],
  related: ['word-counter'],
};

export default tool;
