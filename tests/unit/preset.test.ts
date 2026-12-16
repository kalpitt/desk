import { describe, expect, it } from 'vitest';
import { findTools } from '../../scripts/tools.ts';
import { presetFromSearch, presetHref } from '../../src/shell/preset.ts';
import type { OptionSpec } from '../../src/shell/types.ts';

const OPTIONS: readonly OptionSpec[] = [
  { type: 'select', id: 'mode', label: 'Mode', default: 'a', choices: [{ value: 'a', label: 'A' }, { value: 'size', label: 'Size' }] },
  { type: 'number', id: 'targetKb', label: 'KB', min: 5, max: 50_000, step: 1, default: 100 },
  { type: 'checkbox', id: 'shrink', label: 'Shrink', default: false },
  { type: 'text', id: 'term', label: 'Term', default: '', maxChars: 100 },
];

describe('options set by the address', () => {
  it('takes choices, numbers and tick boxes the option allows', () => {
    const got = presetFromSearch(OPTIONS, '?mode=size&targetKb=20&shrink=1');
    expect([...got]).toEqual([
      ['mode', 'size'],
      ['targetKb', 20],
      ['shrink', true],
    ]);
    expect(presetFromSearch(OPTIONS, '?shrink=0').get('shrink')).toBe(false);
    // A number between the option's steps is not one it allows.
    expect(presetFromSearch(OPTIONS, '?targetKb=12.5').has('targetKb')).toBe(false);
    expect(presetFromSearch(OPTIONS, '?targetKb=12.0').get('targetKb')).toBe(12);
  });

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

  it('builds a link only from values the tool takes', () => {
    expect(presetHref('compress-image', OPTIONS, { mode: 'size', targetKb: 20, shrink: true })).toBe('/compress-image?mode=size&targetKb=20&shrink=1');
    expect(presetHref('compress-image', OPTIONS, {})).toBe('/compress-image');
    expect(() => presetHref('compress-image', OPTIONS, { mode: 'nope' })).toThrow(/mode/);
    expect(() => presetHref('compress-image', OPTIONS, { targetKb: 1 })).toThrow(/targetKb/);
    expect(() => presetHref('compress-image', OPTIONS, { term: 'x' })).toThrow(/term/);
  });

  it('works with the real tools that form pages will open', async () => {
    const tools = new Map((await findTools(process.cwd(), { includeTestTools: false })).map((t) => [t.def.slug, t.def]));
    const ci = tools.get('compress-image')!;
    expect(presetHref('compress-image', ci.options, { mode: 'size', targetKb: 20, allowShrink: true, format: 'jpeg' })).toBe(
      '/compress-image?mode=size&targetKb=20&allowShrink=1&format=jpeg',
    );
    const ri = tools.get('resize-image')!;
    expect(presetHref('resize-image', ri.options, { by: 'preset', preset: 'photo-35x45', limit: 'kb', maxKb: 50, format: 'jpeg' })).toBe(
      '/resize-image?by=preset&preset=photo-35x45&limit=kb&maxKb=50&format=jpeg',
    );
    const cp = tools.get('compress-pdf')!;
    expect(presetHref('compress-pdf', cp.options, { level: 'strong' })).toBe('/compress-pdf?level=strong');
  });
});
