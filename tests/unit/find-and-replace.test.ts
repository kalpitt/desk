// Find and replace: exact outputs and counts for made-up text, plain and regex.
import { describe, expect, it } from 'vitest';
import { findAndReplace, type ReplaceOptions } from '../../src/tools/find-and-replace/replace.ts';

const base: ReplaceOptions = { find: '', replace: '', regex: false, caseSensitive: false, wholeWords: false };
const run = (text: string, o: Partial<ReplaceOptions>) => findAndReplace(text, { ...base, ...o });

describe('find and replace', () => {
  it('replaces every plain match, ignoring case by default', () => {
    expect(run('Desk desk DESK', { find: 'desk', replace: 'table' })).toEqual({ text: 'table table table', count: 3 });
    expect(run('Desk desk DESK', { find: 'desk', replace: 'table', caseSensitive: true })).toEqual({ text: 'Desk table DESK', count: 1 });
  });
});
