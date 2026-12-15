import { describe, expect, it } from 'vitest';
import { copy } from '../../src/site/copy.ts';
import type { ErrorCode, FileInput } from '../../src/shell/types.ts';

// Banned words and patterns from AGENTS.md "Voice".
const BANNED = /\b(seamless(ly)?|effortless(ly)?|powerful|supercharge[ds]?|elevate[ds]?|oops)\b|!/i;
const EMOJI = /\p{Extended_Pictographic}/u;

// Every error code, as a record keyed by the ErrorCode type: a new code that is not listed here fails the type check.
const CODES: Record<ErrorCode, true> = {
  'no-input': true, 'too-few': true, 'empty-file': true, 'empty-text': true, 'wrong-type': true, 'too-big': true,
  'too-big-total': true, 'too-many': true, 'too-long': true, damaged: true, locked: true, 'too-complex': true,
  'bad-pattern': true, 'bad-pages': true, 'over-capacity': true, 'zip-bomb': true, 'bad-logo': true, 'no-area': true,
  'no-characters': true, 'no-signature': true, 'no-marks': true, 'no-fields': true, 'cannot-flatten': true,
  'passwords-differ': true, 'wrong-password': true, 'camera-blocked': true, 'no-camera': true, timeout: true,
  cancelled: true, 'out-of-memory': true, failed: true,
};
const ALL_CODES = Object.keys(CODES) as ErrorCode[];

const input: FileInput = { kind: 'files', accepts: ['pdf', 'png'], multiple: true, maxFiles: 20, maxFileBytes: 100_000_000, maxTotalBytes: 250_000_000 };

function allStrings(): string[] {
  const out: string[] = [];
  for (const v of Object.values(copy)) if (typeof v === 'string') out.push(v);
  out.push(...Object.values(copy.notice));
  for (const c of ALL_CODES) out.push(copy.error(c, { input, fileName: 'report.pdf', timeoutMs: 60_000 }));
  out.push(copy.fileLimits(input), copy.dropHint(input), copy.sizes(1000, 500, '50% smaller'), copy.selected(1), copy.selected(3));
  return out;
}

describe('shared wording', () => {
  it('keeps the privacy promise word for word (AGENTS.md rule 7)', () => {
    expect(copy.promise).toBe('Your files never leave your device.');
  });

  it('has a message for every error code, naming the file where there is one', () => {
    for (const c of ALL_CODES) {
      const text = copy.error(c, { input, fileName: 'report.pdf', timeoutMs: 60_000 });
      expect(text.length, c).toBeGreaterThan(10);
      // No unfilled part of a message, such as "undefined" or "NaN" from a missing file name or number.
      expect(text, c).not.toMatch(/undefined|null|NaN|\[object/);
    }
    expect(ALL_CODES).toHaveLength(31);
    expect(copy.error('damaged', { input, fileName: 'report.pdf' })).toContain('report.pdf');
    expect(copy.error('too-big', { input, fileName: 'report.pdf' })).toContain('100 MB');
    expect(copy.error('timeout', { input, timeoutMs: 60_000 })).toContain('60 seconds');
    expect(copy.error('wrong-type', { input, fileName: 'x.pdf' })).toContain('PDF or PNG');
  });

  it('uses no banned words, exclamation marks or emoji', () => {
    for (const s of allStrings()) {
      expect(s, s).not.toMatch(BANNED);
      expect(s, s).not.toMatch(EMOJI);
    }
  });
});
