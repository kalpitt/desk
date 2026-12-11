// URL encode and decode: exact results for made-up text, and positions of bad sequences.
import { describe, expect, it } from 'vitest';
import { decodeUrl, encodeUrl } from '../../src/tools/url-encode/url.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('url encode', () => {
  it('encodes like encodeURIComponent and encodeURI', () => {
    const s = 'https://desk.kalpit.me/a b?q=किताब ₹500&x=#y';
    expect(encodeUrl(s, 'component', false)).toBe(encodeURIComponent(s));
    expect(encodeUrl(s, 'full', false)).toBe(encodeURI(s));
    expect(encodeUrl('a b', 'component', true)).toBe('a+b');
    expect(encodeUrl('₹', 'component', false)).toBe('%E2%82%B9');
  });

  it('does not throw on a broken half of an emoji', () => {
    expect(encodeUrl('a\ud83d', 'component', false)).toBe('a%EF%BF%BD');
  });

  it('keeps a byte order mark at the start instead of dropping it', () => {
    expect(decodeUrl('%EF%BB%BFa', false)).toEqual({ ok: true, text: '\uFEFFa' });
  });

  it('round-trips Hindi, ₹ and emoji', () => {
    for (const scope of ['component', 'full'] as const) {
      const r = decodeUrl(encodeUrl(TRICKY_TEXT, scope, false), false);
      expect(r).toEqual({ ok: true, text: TRICKY_TEXT });
    }
  });

  it('decodes + as a space only when asked, and keeps text without % as is', () => {
    expect(decodeUrl('a+b%20c', true)).toEqual({ ok: true, text: 'a b c' });
    expect(decodeUrl('a+b%20c', false)).toEqual({ ok: true, text: 'a+b c' });
    expect(decodeUrl('%e2%82%b9 lower-case hex', false)).toEqual({ ok: true, text: '₹ lower-case hex' });
  });

  it('points at the first bad sequence', () => {
    expect(decodeUrl('ok %zz', false)).toEqual({ ok: false, at: 3 });
    expect(decodeUrl('100%', false)).toEqual({ ok: false, at: 3 });
    expect(decodeUrl('a %E2%82 b', false)).toEqual({ ok: false, at: 2 });
    expect(decodeUrl('%FF', false)).toEqual({ ok: false, at: 0 });
  });
});
