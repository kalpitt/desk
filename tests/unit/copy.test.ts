import { describe, expect, it } from 'vitest';
import { copy } from '../../src/site/copy.ts';
import type { ErrorCode, FileInput } from '../../src/shell/types.ts';

// Banned words and patterns from AGENTS.md "Voice".
const BANNED = /\b(seamless(ly)?|effortless(ly)?|powerful|supercharge[ds]?|elevate[ds]?|oops)\b|!/i;
const EMOJI = /\p{Extended_Pictographic}/u;

const ALL_CODES: ErrorCode[] = [
  'no-input', 'empty-file', 'empty-text', 'wrong-type', 'too-big', 'too-big-total', 'too-many', 'too-long',
  'damaged', 'locked', 'too-complex', 'timeout', 'cancelled', 'out-of-memory', 'failed',
];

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
      expect(text.length).toBeGreaterThan(10);
    }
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
