// Text compare: exact differences for made-up texts, in Hindi and English.
import { describe, expect, it } from 'vitest';
import { compareTexts, sameText, type CompareOptions } from '../../src/tools/text-compare/compare.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const base: CompareOptions = { unit: 'words', ignoreCase: false, ignoreWhitespace: false };
const cmp = (a: string, b: string, o: Partial<CompareOptions> = {}) => compareTexts(a, b, { ...base, ...o });
/** Rebuild each text from the parts: the first from same + removed, the second from same + added. */
const rebuild = (parts: { kind: string; text: string }[], side: 'first' | 'second') =>
  parts.filter((p) => p.kind === 'same' || p.kind === (side === 'first' ? 'removed' : 'added')).map((p) => p.text).join('');

describe('text compare', () => {
  it('marks changed Hindi and English words, keeping words whole', () => {
    const r = cmp('मेरा नाम राम है। The cat sat.', 'मेरा नाम श्याम है। The dog sat.');
    expect(r.parts.filter((p) => p.kind !== 'same')).toEqual([
      { kind: 'removed', text: 'राम' },
      { kind: 'added', text: 'श्याम' },
      { kind: 'removed', text: 'cat' },
      { kind: 'added', text: 'dog' },
    ]);
    expect(r).toMatchObject({ added: 2, removed: 2, fellBackToLines: false });
  });

  it('gives back exactly both texts from the parts', () => {
    const a = `${TRICKY_TEXT}\nline two\n₹500 total`;
    const b = `${TRICKY_TEXT}\nline 2\n₹600 total\nextra`;
    for (const unit of ['lines', 'characters'] as const) {
      const r = cmp(a, b, { unit });
      expect(rebuild(r.parts, 'first')).toBe(a);
      expect(rebuild(r.parts, 'second')).toBe(b);
    }
  });

  it('compares lines, optionally ignoring case and extra spaces, and shows the original lines', () => {
    expect(cmp('a\nb\nc\n', 'a\nB\nc\nd\n', { unit: 'lines' }).parts).toEqual([
      { kind: 'same', text: 'a\n' },
      { kind: 'removed', text: 'b\n' },
      { kind: 'added', text: 'B\n' },
      { kind: 'same', text: 'c\n' },
      { kind: 'added', text: 'd\n' },
    ]);
    expect(cmp('a\nb\n', 'a\nB\n', { unit: 'lines', ignoreCase: true }).parts).toEqual([{ kind: 'same', text: 'a\nB\n' }]);
    expect(cmp('x  =  1\n', 'x = 1\n', { unit: 'lines', ignoreWhitespace: true }).added).toBe(0);
    expect(cmp('x  =  1\n', 'x = 1\n', { unit: 'lines' }).added).toBe(1);
  });

  it('compares letter by letter', () => {
    const r = cmp('colour', 'color', { unit: 'characters' });
    expect(r.parts).toEqual([
      { kind: 'same', text: 'colo' },
      { kind: 'removed', text: 'u' },
      { kind: 'same', text: 'r' },
    ]);
  });

  it('knows texts that differ only in spaces or line breaks from texts that are the same', () => {
    expect(sameText('₹500\r\nदो', '₹500\nदो', false)).toBe(true);
    for (const [first, second] of [['a  b', 'a b'], ['a\nb', 'a b'], ['a\n', 'a']] as const) {
      const r = compareTexts(first, second, base);
      expect([r.added, r.removed], first).toEqual([0, 0]);
      expect(sameText(first, second, false), first).toBe(false);
    }
    expect(sameText('Asha', 'asha', false)).toBe(false);
    expect(sameText('Asha', 'asha', true)).toBe(true);
  });

  it('treats Windows and Unix line breaks as the same, and reports identical texts', () => {
    const r = cmp('one\r\ntwo', 'one\ntwo', { unit: 'lines' });
    expect(r).toMatchObject({ added: 0, removed: 0 });
  });

  it('falls back to lines when two long, very different texts would take too long word by word', () => {
    const a = Array.from({ length: 40_000 }, (_, i) => `alpha${i}`).join(' ');
    const b = Array.from({ length: 40_000 }, (_, i) => `beta${i}`).join(' ');
    const start = performance.now();
    const r = cmp(a, b);
    expect(performance.now() - start).toBeLessThan(12_000);
    expect(r.fellBackToLines).toBe(true);
    expect(rebuild(r.parts, 'second')).toBe(b);
  }, 20_000);
});
