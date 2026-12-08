// Regex tester: exact matches, positions and groups for made-up text.
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { MAX_LISTED, testRegex, type RegexOptions } from '../../src/tools/regex-tester/test-regex.ts';

const base: RegexOptions = { pattern: '', ignoreCase: false, multiline: false, dotAll: false, unicode: true };
const run = (text: string, o: Partial<RegexOptions>) => testRegex(text, { ...base, ...o });

describe('regex tester', () => {
  it('finds every match with line, column and groups', () => {
    const r = run('Total ₹500\nTax ₹90 and ₹1,200', { pattern: '₹(?<amount>[\\d,]+)' });
    expect(r.count).toBe(3);
    expect(r.matches.map((m) => [m.text, m.line, m.column])).toEqual([
      ['₹500', 1, 7],
      ['₹90', 2, 5],
      ['₹1,200', 2, 13],
    ]);
    expect(r.matches[0]?.groups).toEqual([
      { name: '1', text: '500' },
      { name: 'amount', text: '500' },
    ]);
    expect(r.report.split('\n')[0]).toBe('Match 1, line 1, column 7: "₹500"');
  });

  it('counts emoji and Hindi code points as one column each', () => {
    const r = run('👩🏽‍💻 किताब x', { pattern: 'x' });
    // 👩 🏽 ZWJ 💻 = 4 code points, then a space, then क ि त ा ब (5) and a space: x is code point 12.
    expect(r.matches[0]?.column).toBe(12);
  });

  it('applies the i, m and s flags', () => {
    expect(run('Desk DESK', { pattern: 'desk', ignoreCase: true }).count).toBe(2);
    expect(run('a\nb', { pattern: '^b$' }).count).toBe(0);
    expect(run('a\nb', { pattern: '^b$', multiline: true }).count).toBe(1);
    expect(run('a\nb', { pattern: 'a.b' }).count).toBe(0);
    expect(run('a\nb', { pattern: 'a.b', dotAll: true }).count).toBe(1);
    expect(run('😀', { pattern: '^.$', unicode: true }).count).toBe(1);
    expect(run('😀', { pattern: '^.$', unicode: false }).count).toBe(0);
  });

  it('shows groups that did not take part', () => {
    expect(run('b', { pattern: '(a)?b' }).report).toBe('Match 1, line 1, column 1: "b"\n  Group 1: (not matched)');
  });

  it('reports a broken pattern with its own code, and an empty pattern as no matches', () => {
    expect(() => run('x', { pattern: '[' })).toThrowError(ToolError);
    expect(run('x', { pattern: '' })).toEqual({ count: 0, matches: [], report: '' });
  });

  it('lists only the first matches but counts them all', () => {
    const r = run('a'.repeat(5_000), { pattern: 'a' });
    expect(r.count).toBe(5_000);
    expect(r.matches).toHaveLength(MAX_LISTED);
    expect(r.report.endsWith('… and 4000 more matches, not listed.')).toBe(true);
  });

  it('handles empty matches and Windows line breaks', () => {
    expect(run('ab', { pattern: 'x*' }).count).toBe(3);
    const r = run('one\r\ntwo\rthree', { pattern: 't\\w+' });
    expect(r.matches.map((m) => [m.line, m.column])).toEqual([
      [2, 1],
      [3, 1],
    ]);
  });
});
