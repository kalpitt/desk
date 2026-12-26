import { describe, expect, it } from 'vitest';
import { decide, HANDOFF_TTL_MS } from '../../src/shell/handoff.ts';

const file = new File(['hello'], 'a.txt', { type: 'text/plain' });
const now = 1_000_000_000;

describe('hand-off from the home page', () => {
  it('gives fresh files to the tool they were left for', () => {
    expect(decide({ slug: 'compress-image', at: now - 1000, files: [file] }, 'compress-image', now)).toBe('take');
  });

  it('deletes files nobody took in time, even for the right tool', () => {
    expect(decide({ slug: 'compress-image', at: now - HANDOFF_TTL_MS - 1, files: [file] }, 'compress-image', now)).toBe('drop');
    expect(decide({ slug: 'compress-image', at: now - HANDOFF_TTL_MS, files: [file] }, 'compress-image', now)).toBe('take');
  });
});
