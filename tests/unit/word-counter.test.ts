// Word counter: exact counts for made-up English, Hindi, mixed and hostile text.
import { describe, expect, it } from 'vitest';
import { countAll } from '../../src/tools/word-counter/count.ts';

describe('word counter', () => {
  it('counts Hindi words by spaces and characters as you see them, including ₹', () => {
    // किताब = कि + ता + ब: 3 characters on screen, 5 code points.
    expect(countAll('किताब').characters).toBe(3);
    const c = countAll('मेरा नाम राम है। किताब ₹500 की है।');
    expect(c.words).toBe(8);
    expect(c.sentences).toBe(2);
    expect(c.paragraphs).toBe(1);
  });
});
