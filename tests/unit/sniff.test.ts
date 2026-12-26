import { describe, expect, it } from 'vitest';
import { sniff } from '../../src/shell/sniff.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

describe('sniff', () => {
  it('ignores names: a renamed file is what its bytes say', () => {
    const renamedText = hostileFiles().find((f) => f.name === 'notes.pdf')!;
    expect(sniff(renamedText.bytes)).toBe('text');
    const renamedPdf = hostileFiles().find((f) => f.name === 'photo.png')!;
    expect(sniff(renamedPdf.bytes)).toBe('pdf');
  });
});
