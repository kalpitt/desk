// Word counter: exact counts for made-up English, Hindi, mixed and hostile text.
import { describe, expect, it } from 'vitest';
import { countAll, countWords } from '../../src/tools/word-counter/count.ts';
import { REDOS_CASES, TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('word counter', () => {
  it('counts a plain English paragraph exactly', () => {
    const c = countAll('The quick brown fox jumps over the lazy dog. It was not amused!');
    expect(c).toEqual({ words: 13, characters: 63, charactersNoSpaces: 51, sentences: 2, paragraphs: 1, readingMinutes: 1 });
  });

  it('counts Hindi words by spaces and characters as you see them, including ₹', () => {
    // किताब = कि + ता + ब: 3 characters on screen, 5 code points.
    expect(countAll('किताब').characters).toBe(3);
    const c = countAll('मेरा नाम राम है। किताब ₹500 की है।');
    expect(c.words).toBe(8);
    expect(c.sentences).toBe(2);
    expect(c.paragraphs).toBe(1);
  });

  it('counts hyphenated words, contractions and amounts as one word, and lone symbols as none', () => {
    expect(countWords("well-known don't ₹500 e-mail")).toBe(4);
    expect(countWords('a – b ₹ … !!')).toBe(2);
    expect(countWords('   ')).toBe(0);
  });

  it('counts Chinese and Thai words without spaces using the word dictionary', () => {
    expect(countWords('我喜欢学习中文')).toBeGreaterThan(1);
    expect(countWords('ภาษาไทยง่าย')).toBeGreaterThan(1);
  });

  it('counts an emoji with a skin tone and an accented letter as one character each', () => {
    expect(countAll('👍🏽').characters).toBe(1);
    expect(countAll('é').characters).toBe(1);
  });

  it('counts each line with text as a paragraph, ignoring blank lines, for every kind of line break', () => {
    const c = countAll('First line.\n\n\nSecond line.\r\nThird line.\rFourth. Fifth.\n   \n');
    expect(c.paragraphs).toBe(5);
    expect(c.sentences).toBe(5);
  });

  it('leaves tabs and line breaks out of characters without spaces', () => {
    const c = countAll('a\tb\nc d');
    expect(c.characters).toBe(7);
    expect(c.charactersNoSpaces).toBe(4);
  });

  it('rounds reading time up at 238 words a minute', () => {
    expect(countAll('').readingMinutes).toBe(0);
    expect(countAll('word '.repeat(238)).readingMinutes).toBe(1);
    expect(countAll('word '.repeat(239)).readingMinutes).toBe(2);
  });

  it('counts 1,000,000 characters well within the time limit', () => {
    const text = 'Desk counts words. '.repeat(52_632).slice(0, 1_000_000);
    const start = performance.now();
    const c = countAll(text);
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(c.characters).toBe(1_000_000);
    expect(c.words).toBeGreaterThan(150_000);
  });

  it('handles the shared tricky text and the ReDoS inputs quickly', () => {
    // श्री गणेश ₹1,00,000.50 — café naïve 𝟘 👩🏽‍💻 (zero-width joiner) end
    expect(countAll(TRICKY_TEXT).words).toBe(7);
    for (const { input } of REDOS_CASES) {
      const start = performance.now();
      countAll(input.repeat(1000));
      expect(performance.now() - start).toBeLessThan(2_000);
    }
  });
});
