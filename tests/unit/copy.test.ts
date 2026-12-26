import { describe, expect, it } from 'vitest';
import { copy } from '../../src/site/copy.ts';

describe('shared wording', () => {
  it('keeps the privacy promise word for word (AGENTS.md rule 7)', () => {
    expect(copy.promise).toBe('Your files never leave your device.');
  });
});
