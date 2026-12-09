import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'text-compare',
  name: 'Text compare',
  category: 'text',
  stamp: 'COMPARED',
  title: 'Compare two texts and see the differences (diff) | Desk',
  description:
    'Paste two versions of a text and see what was removed and added, word by word, line by line or letter by letter, inline or side by side. Works for Hindi. Free, and both texts stay on your device.',
  lead: 'See what changed between two versions of a text, word by word or line by line.',
  action: 'Compare',
  input: { kind: 'text', label: 'First text (the original)', maxChars: 500_000, live: true },
  options: [
    { type: 'text', id: 'second', label: 'Second text (the changed version)', default: '', maxChars: 500_000, multiline: true },
    {
      type: 'select',
      id: 'unit',
      label: 'Compare',
      default: 'words',
      choices: [
        { value: 'words', label: 'Word by word' },
        { value: 'lines', label: 'Line by line' },
        { value: 'characters', label: 'Letter by letter' },
      ],
    },
    {
      type: 'select',
      id: 'layout',
      label: 'Show',
      default: 'inline',
      choices: [
        { value: 'inline', label: 'In one text' },
        { value: 'side-by-side', label: 'Side by side' },
      ],
    },
    { type: 'checkbox', id: 'ignoreCase', label: 'Ignore capital and small letters', default: false },
    { type: 'checkbox', id: 'ignoreWhitespace', label: 'Ignore extra spaces in lines', default: false, showIf: { option: 'unit', value: 'lines' } },
  ],
  timeoutMs: 15_000,
  howTo: [
    'Paste the original text in the first box and the changed version in the second.',
    'The differences appear under the boxes as you type. Removed text is struck through on red, added text is underlined on green.',
    'Pick line by line for code or lists, and side by side to read both versions next to each other.',
  ],
  whatHappens: [
    'Desk finds the smallest set of removals and additions that turns the first text into the second, using the open-source diff library for JavaScript.',
    'Word by word suits letters, essays and contracts. A change to spaces alone is not shown in this mode. Hindi words count as whole words, vowel signs included.',
    'Line by line suits code, lists and spreadsheets copied as text. Letter by letter shows one changed letter, such as in a name or an ID.',
    'Comparing long, very different texts word by word can take a long time. After 3 seconds Desk compares them line by line instead and says so in the counts.',
  ],
  privacyNote: 'Both texts are compared by code running in this tab, on your device. Desk does not send or save either text, so drafts and contracts are safe to paste.',
  questions: [
    {
      q: 'Can I compare two Word documents or PDFs?',
      a: 'Copy the text out of each document and paste it here. Formatting such as bold is not compared, only the words.',
    },
    {
      q: 'Why does a moved paragraph show as removed in one place and added in another?',
      a: 'The comparison reads both texts from top to bottom. Text that moved looks like it was deleted where it was and typed in again where it is now.',
    },
    {
      q: 'How long can the texts be?',
      a: 'Up to 500,000 characters each, about 80,000 words.',
    },
  ],
  related: ['word-counter', 'find-and-replace'],
};

export default tool;
