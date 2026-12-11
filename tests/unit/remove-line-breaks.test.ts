// Remove line breaks: exact outputs for made-up text with broken lines.
import { describe, expect, it } from 'vitest';
import { cleanText, type CleanOptions } from '../../src/tools/remove-line-breaks/clean.ts';
import { REDOS_CASES, TRICKY_TEXT } from '../fixtures/hostile.ts';

const base: CleanOptions = { keepParagraphs: true, collapseSpaces: true, joinWith: 'space', joinHyphens: false };

describe('remove line breaks', () => {
  it('joins lines inside a paragraph and keeps one blank line between paragraphs', () => {
    const r = cleanText('This is a line\nbroken in two.\n\n\n\nSecond   paragraph\r\n  here.\n', base);
    expect(r.text).toBe('This is a line broken in two.\n\nSecond paragraph here.');
    expect(r.breaksRemoved).toBe(5);
  });

  it('joins everything into one paragraph when paragraph breaks are off', () => {
    expect(cleanText('One\ntwo\n\nthree', { ...base, keepParagraphs: false }).text).toBe('One two three');
  });

  it('keeps spaces and tabs as they are when extra-space removal is off', () => {
    expect(cleanText('a  b\t\nc', { ...base, collapseSpaces: false }).text).toBe('a  b\t c');
  });

  it('joins words split by a hyphen only before a small letter', () => {
    const o = { ...base, joinHyphens: true };
    expect(cleanText('an exam-\nple of Hindi-\nEnglish', o).text).toBe('an example of Hindi- English');
    expect(cleanText('an exam-\nple', base).text).toBe('an exam- ple');
  });

  it('joins with nothing for scripts without spaces', () => {
    expect(cleanText('我喜欢\n学习中文', { ...base, joinWith: 'nothing' }).text).toBe('我喜欢学习中文');
  });

  it('keeps Hindi, ₹ and emoji exactly', () => {
    expect(cleanText(`${TRICKY_TEXT}\nमेरा नाम`, base).text).toBe(`${TRICKY_TEXT.replace(/\s+/gu, ' ').trim()} मेरा नाम`);
    expect(cleanText('श्री\nगणेश ₹1,00,000', base).text).toBe('श्री गणेश ₹1,00,000');
  });

  it('handles empty input, the ReDoS inputs and a million characters quickly', () => {
    expect(cleanText('', base)).toEqual({ text: '', breaksRemoved: 0 });
    expect(cleanText('\n\n\n', base)).toEqual({ text: '', breaksRemoved: 3 });
    for (const { input } of REDOS_CASES) {
      const start = performance.now();
      cleanText(`${input}\n`.repeat(2000), { ...base, joinHyphens: true });
      expect(performance.now() - start).toBeLessThan(2_000);
    }
    const big = 'line of text\n'.repeat(76_000);
    const start = performance.now();
    expect(cleanText(big, base).breaksRemoved).toBe(76_000);
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});

describe('Remove line breaks: long text', () => {
  it('joins 50,000 hyphenated lines quickly', () => {
    const text = Array.from({ length: 50_000 }, (_, i) => (i % 2 ? 'ing words here' : 'start- ')).join('\n');
    const t = performance.now();
    const out = cleanText(text, { ...base, joinHyphens: true });
    expect(performance.now() - t).toBeLessThan(2000);
    expect(out.text.startsWith('starting words here starting words here')).toBe(true);
  });
});
