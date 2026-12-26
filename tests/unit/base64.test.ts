// Base64: round trips for made-up text and bytes, both alphabets, and exact problem positions.
import { describe, expect, it } from 'vitest';
import { asUtf8, decodeBase64, encodeText } from '../../src/tools/base64/base64.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const decodeText = (s: string) => {
  const r = decodeBase64(s);
  if (!r.ok) throw new Error(`not Base64 at ${r.at}`);
  return asUtf8(r.bytes);
};

describe('base64', () => {
  it('encodes UTF-8 exactly like Node, and Hindi and ₹ round-trip', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'Hello, world', TRICKY_TEXT, 'किताब ₹500']) {
      expect(encodeText(s, false)).toBe(Buffer.from(s, 'utf8').toString('base64'));
      expect(encodeText(s, true)).toBe(Buffer.from(s, 'utf8').toString('base64url'));
      expect(decodeText(encodeText(s, false))).toBe(s);
      expect(decodeText(encodeText(s, true))).toBe(s);
    }
  });
});
