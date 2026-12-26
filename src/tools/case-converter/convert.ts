// Case changes. Pure functions, so they can be tested in Node. Letters without case (Hindi, Chinese, digits, ₹) pass through.

export const CASES = ['upper', 'lower', 'title', 'sentence', 'camel', 'pascal', 'snake', 'kebab', 'constant'] as const;
export type CaseName = (typeof CASES)[number];

const wordSeg = new Intl.Segmenter(undefined, { granularity: 'word' });
const LETTER = /\p{L}/u;
/** "1st", "22nd" and "10am" keep small letters. */
const AFTER_NUMBER = /^\d+(?:st|nd|rd|th|am|pm)$/i;

/** Upper-case the first letter of a piece of text and lower-case the rest, without splitting "é" or "कि". */
function capitalise(word: string): string {
  const m = LETTER.exec(word);
  if (!m || AFTER_NUMBER.test(word)) return word.toLowerCase();
  const at = m.index;
  const first = String.fromCodePoint(word.codePointAt(at) ?? 0);
  return word.slice(0, at).toLowerCase() + first.toUpperCase() + word.slice(at + first.length).toLowerCase();
}

function titleCase(text: string): string {
  let out = '';
  for (const s of wordSeg.segment(text)) out += s.isWordLike ? capitalise(s.segment) : s.segment;
  return out;
}

/**
 * Lower everything, then capitalise the first letter of the text, of each line, and after ". ", "? ", "! " or "। ".
 * A sentence that starts with a number ("3 apples") has its first word already, so nothing is capitalised. A number
 * that only marks a list item or a heading ("1) milk", "2024 - report") is not a word: what follows is the start.
 * A simple scan rather than Intl.Segmenter, which does not end a sentence before a lower-case letter.
 */
function sentenceCase(text: string): string {
  let out = '';
  let capNext = true;
  let afterEnd = false;
  /** Right after a number that starts a sentence, or after the space behind it. */
  let number: 'at' | 'space' | null = null;
  for (const ch of text.toLowerCase()) {
    const marker: boolean = (number === 'at' && /[)\]}:]/u.test(ch)) || (number === 'space' && /\p{Pd}/u.test(ch));
    if (marker) capNext = true;
    number = number && !marker && /\s/u.test(ch) ? 'space' : number === 'at' && /\p{N}/u.test(ch) ? 'at' : null;
    if (/[\r\n\u2028\u2029]/u.test(ch)) {
      capNext = true;
      afterEnd = false;
    } else if (/\s/u.test(ch)) {
      if (afterEnd) capNext = true;
    } else if (/[.!?\u0964]/u.test(ch)) {
      afterEnd = true;
      capNext = false;
    } else {
      afterEnd = false;
      if (capNext && LETTER.test(ch)) {
        out += ch.toUpperCase();
        capNext = false;
        continue;
      }
      if (capNext && /\p{N}/u.test(ch)) {
        capNext = false;
        number = 'at';
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Split one line into words for code-style names: at spaces and punctuation, and where "fooBar" or "HTMLParser"
 * changes case. Letters with their marks and digits stay together, so Hindi words are kept whole.
 */
export function codeWords(line: string): string[] {
  const words: string[] = [];
  for (const chunk of line.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    const parts = chunk.match(/\p{Lu}+(?=\p{Lu}\p{Ll})|\p{Lu}?[\p{Ll}\p{M}]+[\p{N}]*|\p{Lu}+[\p{N}]*|[\p{L}\p{M}\p{N}]+/gu) ?? [chunk];
    // A loop, not push(...parts): a long line can split into hundreds of thousands of words.
    for (const p of parts) words.push(p);
  }
  return words;
}

function codeCase(text: string, join: (words: string[]) => string): string {
  return text
    .split(/(\r\n|[\r\n\u2028\u2029])/u)
    .map((part, i) => (i % 2 === 1 ? part : join(codeWords(part))))
    .join('');
}

export function convertCase(text: string, to: CaseName): string {
  switch (to) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return titleCase(text);
    case 'sentence':
      return sentenceCase(text);
    case 'camel':
      return codeCase(text, (w) => w.map((x, i) => (i === 0 ? x.toLowerCase() : capitalise(x))).join(''));
    case 'pascal':
      return codeCase(text, (w) => w.map(capitalise).join(''));
    case 'snake':
      return codeCase(text, (w) => w.map((x) => x.toLowerCase()).join('_'));
    case 'kebab':
      return codeCase(text, (w) => w.map((x) => x.toLowerCase()).join('-'));
    case 'constant':
      return codeCase(text, (w) => w.map((x) => x.toUpperCase()).join('_'));
  }
}
