// Word, character, sentence and paragraph counts. Pure functions, so they can be tested in Node.

/** Average silent reading speed for adults, in words a minute (Brysbaert 2019, a review of 190 studies). */
export const READING_WPM = 238;

export interface Counts {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
}

// Scripts written without spaces between words. Inside these, words are found with the browser's word dictionary.
const NO_SPACE_SCRIPTS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const HAS_WORD_CHAR = /[\p{L}\p{N}]/u;
const SPACE = /^\s+$/u;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const wordSeg = new Intl.Segmenter(undefined, { granularity: 'word' });
const sentenceSeg = new Intl.Segmenter(undefined, { granularity: 'sentence' });

/**
 * Words are counted like a word processor: anything between spaces that has a letter or a digit is one word,
 * so "well-known", "don't" and "₹500" are one word each, and a lone "–" or "₹" is none.
 * Hindi and other scripts with spaces work the same way. Chinese, Japanese, Thai and similar scripts have no spaces,
 * so their words are found with Intl.Segmenter.
 */
export function countWords(text: string): number {
  let n = 0;
  for (const token of text.split(/\s+/u)) {
    if (!HAS_WORD_CHAR.test(token)) continue;
    if (NO_SPACE_SCRIPTS.test(token)) {
      for (const s of wordSeg.segment(token)) if (s.isWordLike) n++;
    } else n++;
  }
  return n;
}

export function countAll(text: string): Counts {
  let characters = 0;
  let spaces = 0;
  // Characters as people see them: "कि", "é" and "👍🏽" are one character each, even when stored as several code points.
  for (const g of graphemes.segment(text)) {
    characters++;
    if (SPACE.test(g.segment)) spaces++;
  }
  let sentences = 0;
  for (const s of sentenceSeg.segment(text)) if (HAS_WORD_CHAR.test(s.segment)) sentences++;
  // A paragraph is a line with some text on it, as in a word processor, where each Enter starts a paragraph.
  const paragraphs = text.split(/\r\n|[\r\n\u2028\u2029]/u).filter((line) => HAS_WORD_CHAR.test(line)).length;
  const words = countWords(text);
  return {
    words,
    characters,
    charactersNoSpaces: characters - spaces,
    sentences,
    paragraphs,
    readingMinutes: words === 0 ? 0 : Math.ceil(words / READING_WPM),
  };
}
