// Regex tester: exact matches, positions and groups for made-up text.
import { describe, expect, it } from 'vitest';
import { testRegex, type RegexOptions } from '../../src/tools/regex-tester/test-regex.ts';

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
});
