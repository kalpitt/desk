import { describe, expect, it } from 'vitest';
import { formatBytes, formatNumber, formatSaving } from '../../src/shell/format.ts';

describe('format', () => {
  it('formats sizes the way forms count them (1 KB = 1,000 bytes)', () => {
    expect(formatBytes(0)).toBe('0 bytes');
    expect(formatBytes(1)).toBe('1 byte');
    expect(formatBytes(999)).toBe('999 bytes');
    expect(formatBytes(1000)).toBe('1 KB');
    expect(formatBytes(49_999)).toBe('50 KB');
    expect(formatBytes(1_536_000)).toBe('1.5 MB');
    expect(formatBytes(999_999)).toBe('1 MB');
    expect(formatBytes(999_500)).toBe('1 MB');
    expect(formatBytes(99_960)).toBe('100 KB');
    expect(formatBytes(250_000_000)).toBe('250 MB');
    expect(() => formatBytes(-1)).toThrow();
    expect(() => formatBytes(Number.NaN)).toThrow();
  });

  it('uses Indian digit grouping', () => {
    expect(formatNumber(1234567)).toBe('12,34,567');
  });

  it('only reports a saving when the file really got smaller', () => {
    expect(formatSaving(1000, 380)).toBe('62% smaller');
    expect(formatSaving(1000, 1000)).toBe('');
    expect(formatSaving(1000, 1200)).toBe('');
    expect(formatSaving(100000, 99999)).toBe('less than 1% smaller');
    expect(formatSaving(0, 0)).toBe('');
  });
});
