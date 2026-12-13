import { describe, expect, it } from 'vitest';
import { decide, HANDOFF_TTL_MS, toFile } from '../../src/shell/handoff.ts';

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
    const bytes = { name: 'a.png', type: 'image/png', lastModified: 5, bytes: new ArrayBuffer(3) };
    expect(decide({ slug: 'compress-image', at: now, files: [bytes] }, 'compress-image', now)).toBe('take');
    for (const bad of [
      undefined,
      null,
      'x',
      {},
      { slug: 'compress-image', at: now },
      { slug: 'compress-image', at: now, files: [] },
      { slug: 'compress-image', at: now, files: ['not a file'] },
      { slug: 'compress-image', at: now, files: [{ ...bytes, bytes: 'abc' }] },
    ]) {
      expect(decide(bad, 'compress-image', now)).toBe('drop');
    }
  });

  it('turns bytes stored in place of a file (WebKit private windows) back into the same file', async () => {
    const f = toFile({ name: 'वेतन ₹.txt', type: 'text/plain', lastModified: 1234, bytes: new TextEncoder().encode('₹500').buffer });
    expect(f).toBeInstanceOf(File);
    expect([f.name, f.type, f.lastModified, await f.text()]).toEqual(['वेतन ₹.txt', 'text/plain', 1234, '₹500']);
    expect(toFile(file)).toBe(file);
  });
});
