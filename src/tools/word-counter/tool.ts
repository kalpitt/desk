import type { ToolDefinition } from '../../shell/types.ts';

const tool: ToolDefinition = {
  slug: 'word-counter',
  name: 'Word counter',
  category: 'text',
  stamp: 'COUNTED',
  title: 'Word counter and character counter, free and private | Desk',
  description:
    'Count words, characters with and without spaces, sentences and paragraphs as you type, with reading time. Works for Hindi and English. Free, no account, and the text stays on your device.',
  lead: 'Count words, characters, sentences and paragraphs as you type.',
  action: 'Count words',
  input: { kind: 'text', label: 'Your text', maxChars: 1_000_000, live: true },
  options: [],
  timeoutMs: 10_000,
  howTo: [
    'Type in the box, or paste text from a document, email or web page.',
    'The counts under the box change as you type, without a button to press.',
    'Check the number you need: words for an essay, characters for a form field or a post.',
  ],
  whatHappens: [
    'Words are counted like a word processor counts them: anything between spaces with a letter or a digit in it is one word. So "well-known", "don\'t" and "₹500" are one word each, and a dash on its own is not a word.',
    'Hindi and other languages written with spaces are counted the same way. Chinese, Japanese and Thai have no spaces between words, so your browser\'s own word list splits them.',
    'Characters are counted as you see them on screen, so "कि", "é" and an emoji with a skin tone are one character each, even though each is stored as more than one code point. Characters without spaces also leaves out tabs and line breaks.',
    'A paragraph is each line that has text on it, the way a word processor starts a new paragraph at every Enter. Sentences end at a full stop, question mark, exclamation mark or the Hindi full stop (।).',
    'Reading time assumes 238 words a minute, the average silent reading speed for adults found by a 2019 review of 190 reading studies, and is rounded up to whole minutes.',
  ],
  privacyNote: 'The text is counted by code running in this tab, on your device. Desk does not send or save what you type. That makes it safe for private drafts and work documents.',
  questions: [
    {
      q: 'Why is my count different from Microsoft Word or Google Docs?',
      a: 'Small differences come from rules for things like dashes, web links and abbreviations. Desk counts "well-known" as one word, as Microsoft Word does.',
    },
    {
      q: 'Does it count Hindi correctly?',
      a: 'Yes. Hindi puts spaces between words, and each word counts once. A letter with a vowel sign, such as "कि", counts as one character.',
    },
    {
      q: 'Why are "Dr." or "e.g." sometimes counted as the end of a sentence?',
      a: 'A full stop followed by a space looks like the end of a sentence. Sentence counts are a close guide, while word and character counts are exact.',
    },
    {
      q: 'Is there a limit?',
      a: 'Up to 1,000,000 characters, which is roughly 160,000 English words. Longer text is refused instead of slowing down your browser.',
    },
  ],
  related: [],
};

export default tool;
