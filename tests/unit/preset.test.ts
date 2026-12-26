import { describe, expect, it } from 'vitest';
import { presetFromSearch } from '../../src/shell/preset.ts';
import type { OptionSpec } from '../../src/shell/types.ts';

const OPTIONS: readonly OptionSpec[] = [
  { type: 'select', id: 'mode', label: 'Mode', default: 'a', choices: [{ value: 'a', label: 'A' }, { value: 'size', label: 'Size' }] },
  { type: 'number', id: 'targetKb', label: 'KB', min: 5, max: 50_000, step: 1, default: 100 },
  { type: 'checkbox', id: 'shrink', label: 'Shrink', default: false },
  { type: 'text', id: 'term', label: 'Term', default: '', maxChars: 100 },
];

describe('options set by the address', () => {
  it('ignores values the option does not allow, typed text and unknown names', () => {
    const got = presetFromSearch(OPTIONS, '?mode=evil&targetKb=2&shrink=yes&term=hello&other=1');
    expect(got.size).toBe(0);
    for (const bad of ['1e3', '-5', '20abc', 'Infinity', 'NaN', '', '0x20', '99999999999', ' 20']) {
      expect(presetFromSearch(OPTIONS, `?targetKb=${encodeURIComponent(bad)}`).has('targetKb'), bad).toBe(false);
    }
    expect(presetFromSearch(OPTIONS, '?targetKb=50000').get('targetKb')).toBe(50_000);
    expect(presetFromSearch(OPTIONS, '?targetKb=50001').has('targetKb')).toBe(false);
    // Names are matched exactly: no prototype tricks, no case folding.
    expect(presetFromSearch(OPTIONS, '?__proto__=1&constructor=1&MODE=size').size).toBe(0);
  });
});
