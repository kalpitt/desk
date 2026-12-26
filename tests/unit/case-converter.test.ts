// Case converter: exact outputs for made-up English, Hindi and mixed text.
import { describe, expect, it } from 'vitest';
import { convertCase } from '../../src/tools/case-converter/convert.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('case converter', () => {
  it('leaves Hindi, ₹, digits and emoji unchanged', () => {
    expect(convertCase(TRICKY_TEXT, 'upper')).toBe('श्री गणेश ₹1,00,000.50 — CAFÉ NAÏVE 𝟘 👩🏽‍💻 ‍ END');
    expect(convertCase('मेरा नाम ₹500', 'upper')).toBe('मेरा नाम ₹500');
    expect(convertCase('मेरा नाम ₹500', 'title')).toBe('मेरा नाम ₹500');
    expect(convertCase('किताब कि', 'snake')).toBe('किताब_कि');
    expect(convertCase('श्री गणेश 👩🏽‍💻', 'upper')).toBe('श्री गणेश 👩🏽‍💻');
  });
});
