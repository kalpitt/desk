// Remove duplicate lines: exact outputs for made-up lists.
import { describe, expect, it } from 'vitest';
import { dedupeLines, type DedupeOptions } from '../../src/tools/remove-duplicate-lines/dedupe.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const base: DedupeOptions = { caseSensitive: true, ignoreEdgeSpaces: true, removeEmpty: true };

describe('remove duplicate lines', () => {
  it('keeps the first of each line, in order, and counts what it removed', () => {
    const r = dedupeLines('asha\nravi\nasha\n\nmeena\nravi\n', base);
    expect(r).toEqual({ text: 'asha\nravi\nmeena', removed: 3, kept: 3 });
  });

  it('treats case as different only when asked', () => {
    expect(dedupeLines('Asha\nasha', base).text).toBe('Asha\nasha');
    expect(dedupeLines('Asha\nasha', { ...base, caseSensitive: false }).text).toBe('Asha');
  });

  it('ignores edge spaces when asked, keeping the first line as typed', () => {
    expect(dedupeLines('  a@example.com\na@example.com \n', base).text).toBe('  a@example.com');
    expect(dedupeLines('a\na ', { ...base, ignoreEdgeSpaces: false }).text).toBe('a\na ');
  });

  it('keeps empty lines when asked, deduplicated like any other line', () => {
    expect(dedupeLines('a\n\nb\n\nc', { ...base, removeEmpty: false })).toEqual({ text: 'a\n\nb\nc', removed: 1, kept: 4 });
  });

  it('treats the two ways of typing é as the same, and keeps Hindi, ₹ and emoji exactly', () => {
    expect(dedupeLines('café\ncafé', base).text).toBe('café');
    expect(dedupeLines(`${TRICKY_TEXT}\n${TRICKY_TEXT}\nकिताब ₹500\nकिताब ₹500`, base).text).toBe(`${TRICKY_TEXT}\nकिताब ₹500`);
  });

  it('handles every kind of line break and 100,000 lines quickly', () => {
    expect(dedupeLines('a\r\nb\ra b c', base).text).toBe('a\nb\nc');
    const big = Array.from({ length: 100_000 }, (_, i) => `user${i % 50_000}@example.com`).join('\n');
    const start = performance.now();
    const r = dedupeLines(big, base);
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(r).toMatchObject({ removed: 50_000, kept: 50_000 });
  });
});
