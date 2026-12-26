// Case converter: exact outputs for made-up English, Hindi and mixed text.
import { describe, expect, it } from 'vitest';
import { codeWords, convertCase } from '../../src/tools/case-converter/convert.ts';
import { REDOS_CASES, TRICKY_TEXT } from '../fixtures/hostile.ts';

describe('case converter', () => {
  it('changes upper and lower case, including accented letters', () => {
    expect(convertCase('Café straße éclair', 'upper')).toBe('CAFÉ STRASSE ÉCLAIR');
    expect(convertCase('CAFÉ ÉCLAIR', 'lower')).toBe('café éclair');
  });

  it('title-cases every word and keeps spacing and punctuation', () => {
    expect(convertCase('the QUICK brown-fox, jumps.\n  over é-mail', 'title')).toBe('The Quick Brown-Fox, Jumps.\n  Over É-Mail');
  });

  it('sentence-cases each sentence, including after line breaks', () => {
    expect(convertCase('HELLO THERE. how ARE you? fine!\nnew LINE', 'sentence')).toBe('Hello there. How are you? Fine!\nNew line');
    expect(convertCase('पहला वाक्य। SECOND one. "quoted START"', 'sentence')).toBe('पहला वाक्य। Second one. "Quoted start"');
  });

  it('leaves 1st, 2nd and 10am small, and a number can start a sentence', () => {
    expect(convertCase('1ST prize, 2nd FLOOR, 10AM in 3D', 'title')).toBe('1st Prize, 2nd Floor, 10am In 3D');
    expect(convertCase('3 APPLES. ₹500 was PAID. 1ST of may\n1. first ITEM', 'sentence')).toBe('3 apples. ₹500 was paid. 1st of may\n1. First item');
    expect(convertCase('1) buy MILK\n(12) an apple\n[3] note\n2024 - annual REPORT\n4: tea', 'sentence')).toBe('1) Buy milk\n(12) An apple\n[3] Note\n2024 - Annual report\n4: Tea');
    expect(convertCase('10-year PLAN. 10:30 is late. 7 items (all NEW)', 'sentence')).toBe('10-year plan. 10:30 is late. 7 items (all new)');
  });

  it('splits code names at spaces, punctuation and case changes', () => {
    expect(codeWords('userID list')).toEqual(['user', 'ID', 'list']);
    expect(codeWords('HTMLParser fooBar version2Update')).toEqual(['HTML', 'Parser', 'foo', 'Bar', 'version2', 'Update']);
    expect(convertCase('userID list', 'camel')).toBe('userIdList');
    expect(convertCase('user-id-list', 'camel')).toBe('userIdList');
    expect(convertCase('Hello world again', 'pascal')).toBe('HelloWorldAgain');
    expect(convertCase('helloWorld Again', 'snake')).toBe('hello_world_again');
    expect(convertCase('Hello World', 'kebab')).toBe('hello-world');
    expect(convertCase('max retry count', 'constant')).toBe('MAX_RETRY_COUNT');
  });

  it('turns each line into its own name and keeps the line breaks', () => {
    expect(convertCase('first name\r\nlast name\n\nage', 'snake')).toBe('first_name\r\nlast_name\n\nage');
  });

  it('leaves Hindi, ₹, digits and emoji unchanged', () => {
    expect(convertCase(TRICKY_TEXT, 'upper')).toBe('श्री गणेश ₹1,00,000.50 — CAFÉ NAÏVE 𝟘 👩🏽‍💻 ‍ END');
    expect(convertCase('मेरा नाम ₹500', 'upper')).toBe('मेरा नाम ₹500');
    expect(convertCase('मेरा नाम ₹500', 'title')).toBe('मेरा नाम ₹500');
    expect(convertCase('किताब कि', 'snake')).toBe('किताब_कि');
    expect(convertCase('श्री गणेश 👩🏽‍💻', 'upper')).toBe('श्री गणेश 👩🏽‍💻');
  });

  it('handles the ReDoS inputs and a million characters quickly', () => {
    for (const { input } of REDOS_CASES) {
      for (const to of ['title', 'sentence', 'camel'] as const) {
        const start = performance.now();
        convertCase(input.repeat(1000), to);
        expect(performance.now() - start).toBeLessThan(2_000);
      }
    }
    const big = 'Some Words Here. '.repeat(60_000);
    const start = performance.now();
    expect(convertCase(big, 'snake').length).toBeGreaterThan(0);
    expect(convertCase(big, 'title').length).toBe(big.length);
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});

describe('large input', () => {
  it('a 600,000-character line that splits into 300,000 words converts without running out of stack', () => {
    const line = 'aB'.repeat(300_000);
    for (const to of ['camel', 'snake', 'kebab'] as const) expect(convertCase(line, to).length).toBeGreaterThan(500_000);
  });
});
