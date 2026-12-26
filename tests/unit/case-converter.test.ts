// Case converter: exact outputs for made-up English, Hindi and mixed text.
import { describe, expect, it } from 'vitest';
import { convertCase } from '../../src/tools/case-converter/convert.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('case converter', () => {
  it('leaves 1st, 2nd and 10am small, and a number can start a sentence', () => {
    expect(convertCase('1ST prize, 2nd FLOOR, 10AM in 3D', 'title')).toBe('1st Prize, 2nd Floor, 10am In 3D');
    expect(convertCase('3 APPLES. ₹500 was PAID. 1ST of may\n1. first ITEM', 'sentence')).toBe('3 apples. ₹500 was paid. 1st of may\n1. First item');
    expect(convertCase('1) buy MILK\n(12) an apple\n[3] note\n2024 - annual REPORT\n4: tea', 'sentence')).toBe('1) Buy milk\n(12) An apple\n[3] Note\n2024 - Annual report\n4: Tea');
    expect(convertCase('10-year PLAN. 10:30 is late. 7 items (all NEW)', 'sentence')).toBe('10-year plan. 10:30 is late. 7 items (all new)');
  });

  it('leaves Hindi, ₹, digits and emoji unchanged', () => {
    expect(convertCase(TRICKY_TEXT, 'upper')).toBe('श्री गणेश ₹1,00,000.50 — CAFÉ NAÏVE 𝟘 👩🏽‍💻 ‍ END');
    expect(convertCase('मेरा नाम ₹500', 'upper')).toBe('मेरा नाम ₹500');
    expect(convertCase('मेरा नाम ₹500', 'title')).toBe('मेरा नाम ₹500');
    expect(convertCase('किताब कि', 'snake')).toBe('किताब_कि');
    expect(convertCase('श्री गणेश 👩🏽‍💻', 'upper')).toBe('श्री गणेश 👩🏽‍💻');
  });
});
