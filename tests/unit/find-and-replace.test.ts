// Find and replace: exact outputs and counts for made-up text, plain and regex.
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { findAndReplace, type ReplaceOptions } from '../../src/tools/find-and-replace/replace.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const base: ReplaceOptions = { find: '', replace: '', regex: false, caseSensitive: false, wholeWords: false };
const run = (text: string, o: Partial<ReplaceOptions>) => findAndReplace(text, { ...base, ...o });

describe('find and replace', () => {
  it('replaces every plain match, ignoring case by default', () => {
    expect(run('Desk desk DESK', { find: 'desk', replace: 'table' })).toEqual({ text: 'table table table', count: 3 });
    expect(run('Desk desk DESK', { find: 'desk', replace: 'table', caseSensitive: true })).toEqual({ text: 'Desk table DESK', count: 1 });
  });

  it('treats special characters in plain mode as plain text, in find and in replace', () => {
    expect(run('a.b a*b (x) $5', { find: 'a.b', replace: '$1' })).toEqual({ text: '$1 a*b (x) $5', count: 1 });
    expect(run('(x) [y] \\z/', { find: '(x) [y] \\z/', replace: 'ok' }).text).toBe('ok');
  });

  it('finds hyphens and every other printable ASCII character as plain text', () => {
    expect(run('e-mail on 2024-01-05', { find: '-', replace: '/' })).toEqual({ text: 'e/mail on 2024/01/05', count: 3 });
    for (let c = 0x21; c < 0x7f; c++) {
      const ch = String.fromCharCode(c);
      expect(run(`«${ch}»`, { find: ch, replace: '¤' })).toEqual({ text: '«¤»', count: 1 });
    }
  });

  it('matches whole words only, in English and Hindi', () => {
    expect(run('cat category cat_x concat cat.', { find: 'cat', replace: 'dog', wholeWords: true })).toEqual({ text: 'dog category cat_x concat dog.', count: 2 });
    // "कि" inside "किताब" is not a whole word; the vowel sign after क counts as part of the word.
    expect(run('कि किताब कि', { find: 'कि', replace: 'की', wholeWords: true }).text).toBe('की किताब की');
    expect(run('क कि', { find: 'क', replace: 'X', wholeWords: true }).text).toBe('X कि');
  });

  it('uses regular expressions with groups and JavaScript replacement patterns', () => {
    expect(run('Asha Rao\nRavi Kumar', { find: '(\\w+) (\\w+)', replace: '$2 $1', regex: true })).toEqual({ text: 'Rao Asha\nKumar Ravi', count: 2 });
    expect(run('₹500 and ₹1,200', { find: '₹(?<n>[\\d,]+)', replace: 'Rs $<n> ($&) $$', regex: true }).text).toBe('Rs 500 (₹500) $ and Rs 1,200 (₹1,200) $');
    expect(run('aaa', { find: 'x*', replace: '-', regex: true })).toEqual({ text: '-a-a-a-', count: 4 });
  });

  it('reports a broken pattern with its own code', () => {
    expect(() => run('text', { find: '([a-', regex: true })).toThrowError(ToolError);
    try {
      run('text', { find: '(', regex: true });
    } catch (e) {
      expect((e as ToolError).code).toBe('bad-pattern');
    }
  });

  it('leaves text unchanged when Find is empty or has no match, and keeps Hindi, ₹ and emoji', () => {
    expect(run(TRICKY_TEXT, { find: '' })).toEqual({ text: TRICKY_TEXT, count: 0 });
    expect(run(TRICKY_TEXT, { find: 'zzz', replace: 'y' })).toEqual({ text: TRICKY_TEXT, count: 0 });
    expect(run(TRICKY_TEXT, { find: 'café', replace: 'CAFE' }).text).toBe('श्री गणेश ₹1,00,000.50 — CAFE naïve 𝟘 👩🏽‍💻 ‍ end');
    expect(run('👩🏽‍💻 ₹', { find: '₹', replace: 'INR' }).text).toBe('👩🏽‍💻 INR');
  });

  it('replaces 100,000 matches in a large text quickly', () => {
    const big = 'old word '.repeat(100_000);
    const start = performance.now();
    const r = run(big, { find: 'old', replace: 'new', wholeWords: true });
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(r.count).toBe(100_000);
    expect(r.text.startsWith('new word new word')).toBe(true);
  });
});
