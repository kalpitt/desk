import { describe, expect, it } from 'vitest';
import { decide, HANDOFF_TTL_MS } from '../../src/shell/handoff.ts';

const file = new File(['hello'], 'a.txt', { type: 'text/plain' });
const now = 1_000_000_000;

describe('hand-off from the home page', () => {
  it('gives fresh files to the tool they were left for', () => {
    expect(decide({ slug: 'compress-image', at: now - 1000, files: [file] }, 'compress-image', now)).toBe('take');
  });

  it('keeps fresh files meant for another tool, which may still be loading', () => {
    expect(decide({ slug: 'merge-pdf', at: now - 1000, files: [file] }, 'compress-image', now)).toBe('keep');
  });

  it('only clears away when no tool is asking', () => {
    expect(decide({ slug: 'merge-pdf', at: now - 1000, files: [file] }, null, now)).toBe('keep');
    expect(decide({ slug: 'merge-pdf', at: now - HANDOFF_TTL_MS - 1, files: [file] }, null, now)).toBe('drop');
  });

  it('deletes files nobody took in time, even for the right tool', () => {
    expect(decide({ slug: 'compress-image', at: now - HANDOFF_TTL_MS - 1, files: [file] }, 'compress-image', now)).toBe('drop');
    expect(decide({ slug: 'compress-image', at: now - HANDOFF_TTL_MS, files: [file] }, 'compress-image', now)).toBe('take');
  });

  it('deletes records from the future (a changed clock) and anything malformed', () => {
    expect(decide({ slug: 'compress-image', at: now + 60_000, files: [file] }, 'compress-image', now)).toBe('drop');
    for (const bad of [undefined, null, 'x', {}, { slug: 'compress-image', at: now }, { slug: 'compress-image', at: now, files: ['not a file'] }]) {
      expect(decide(bad, 'compress-image', now)).toBe('drop');
    }
  });
});
