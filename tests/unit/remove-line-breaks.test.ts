// Remove line breaks: exact outputs for made-up text with broken lines.
import { describe, expect, it } from 'vitest';
import { cleanText, type CleanOptions } from '../../src/tools/remove-line-breaks/clean.ts';

const base: CleanOptions = { keepParagraphs: true, collapseSpaces: true, joinWith: 'space', joinHyphens: false };

describe('remove line breaks', () => {
  it('joins lines inside a paragraph and keeps one blank line between paragraphs', () => {
    const r = cleanText('This is a line\nbroken in two.\n\n\n\nSecond   paragraph\r\n  here.\n', base);
    expect(r.text).toBe('This is a line broken in two.\n\nSecond paragraph here.');
    expect(r.breaksRemoved).toBe(5);
  });
});
