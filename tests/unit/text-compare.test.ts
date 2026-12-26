// Text compare: exact differences for made-up texts, in Hindi and English.
import { describe, expect, it } from 'vitest';
import { compareTexts, type CompareOptions } from '../../src/tools/text-compare/compare.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const base: CompareOptions = { unit: 'words', ignoreCase: false, ignoreWhitespace: false };
const cmp = (a: string, b: string, o: Partial<CompareOptions> = {}) => compareTexts(a, b, { ...base, ...o });
/** Rebuild each text from the parts: the first from same + removed, the second from same + added. */
const rebuild = (parts: { kind: string; text: string }[], side: 'first' | 'second') =>
  parts.filter((p) => p.kind === 'same' || p.kind === (side === 'first' ? 'removed' : 'added')).map((p) => p.text).join('');

describe('text compare', () => {
  it('gives back exactly both texts from the parts', () => {
    const a = `${TRICKY_TEXT}\nline two\n₹500 total`;
    const b = `${TRICKY_TEXT}\nline 2\n₹600 total\nextra`;
    for (const unit of ['lines', 'characters'] as const) {
      const r = cmp(a, b, { unit });
      expect(rebuild(r.parts, 'first')).toBe(a);
      expect(rebuild(r.parts, 'second')).toBe(b);
    }
  });
});
