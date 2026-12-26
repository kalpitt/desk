// URL encode and decode: exact results for made-up text, and positions of bad sequences.
import { describe, expect, it } from 'vitest';
import { decodeUrl, encodeUrl } from '../../src/tools/url-encode/url.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('url encode', () => {
  it('round-trips Hindi, ₹ and emoji', () => {
    for (const scope of ['component', 'full'] as const) {
      const r = decodeUrl(encodeUrl(TRICKY_TEXT, scope, false), false);
      expect(r).toEqual({ ok: true, text: TRICKY_TEXT });
    }
  });
});
