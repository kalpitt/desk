// Remove duplicate lines: exact outputs for made-up lists.
import { describe, expect, it } from 'vitest';
import { dedupeLines, type DedupeOptions } from '../../src/tools/remove-duplicate-lines/dedupe.ts';

const base: DedupeOptions = { caseSensitive: true, ignoreEdgeSpaces: true, removeEmpty: true };

describe('remove duplicate lines', () => {
  it('keeps the first of each line, in order, and counts what it removed', () => {
    const r = dedupeLines('asha\nravi\nasha\n\nmeena\nravi\n', base);
    expect(r).toEqual({ text: 'asha\nravi\nmeena', removed: 3, kept: 3 });
  });
});
