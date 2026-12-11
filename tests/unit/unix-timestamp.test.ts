// Unix timestamp converter: exact conversions with a fixed "now".
import { describe, expect, it } from 'vitest';
import { parseInput, report } from '../../src/tools/unix-timestamp/time.ts';

const NOW = 1_800_000_000_000; // 2027-01-15 08:00:00 UTC
const ms = (s: string, unit: 'auto' | 'seconds' | 'milliseconds' = 'auto', zone: 'local' | 'ist' | 'utc' = 'utc') => {
  const p = parseInput(s, unit, zone, NOW);
  return p.ok ? p.ms : null;
};

describe('unix timestamp', () => {
  it('reads years 0 to 99 as written, not as 1900 to 1999', () => {
    expect(ms('0050-01-01T00:00:00Z')).toBe(-60_589_296_000_000);
    expect(ms('0000-03-01', 'auto', 'ist')).toBe(-62_162_035_200_000 - 330 * 60_000);
    expect(ms('0050-02-29')).toBeNull();
    expect(ms('0000-02-29')).toBe(-62_162_035_200_000 - 86_400_000);
  });

  it('detects seconds, milliseconds, microseconds and nanoseconds', () => {
    expect(ms('1800000000')).toBe(NOW);
    expect(ms('1800000000000')).toBe(NOW);
    expect(ms('1800000000000000')).toBe(NOW);
    expect(ms('1800000000000000000')).toBe(NOW);
    expect(ms('-86400')).toBe(-86_400_000);
    expect(ms('1800000000', 'milliseconds')).toBe(1_800_000_000);
    expect(ms('1,80,00,00,000')).toBe(NOW);
  });

  it('reads ISO dates in UTC, IST or with their own zone', () => {
    expect(ms('2027-01-15T08:00:00Z')).toBe(NOW);
    expect(ms('2027-01-15 13:30', 'auto', 'ist')).toBe(NOW);
    expect(ms('2027-01-15 08:00', 'auto', 'utc')).toBe(NOW);
    expect(ms('2027-01-15T13:30:00+05:30', 'auto', 'utc')).toBe(NOW);
    expect(ms('2027-01-15T03:00:00-0500')).toBe(NOW);
    expect(ms('2027-01-15T08:00:00.250Z')).toBe(NOW + 250);
    expect(ms('2027-01-15')).toBe(Date.UTC(2027, 0, 15));
    expect(ms('now')).toBe(NOW);
  });

  it('refuses impossible dates and nonsense', () => {
    for (const s of ['2026-02-30', '2027-01-15 24:00', '15/01/2027', 'tomorrow', '', '12abc']) expect(ms(s), s).toBeNull();
  });

  it('reports UTC, IST, the local zone and how far away it is', () => {
    const p = parseInput('1799996400', 'auto', 'utc', NOW);
    const r = p.ok ? report(p, NOW, 'America/New_York') : '';
    expect(r).toContain('Read as: seconds');
    expect(r).toContain('ISO 8601 (UTC): 2027-01-15T07:00:00.000Z');
    expect(r).toContain('India (IST): Fri, 15 Jan, 2027, 12:30:00 pm');
    expect(r).toContain('Your time zone (America/New_York): Fri, 15 Jan, 2027, 2:00:00 am');
    expect(r).toContain('That is 1 hour ago.');
    const inIndia = p.ok ? report(p, NOW, 'Asia/Kolkata') : '';
    expect(inIndia).not.toContain('Your time zone');
  });

  it('says when a number is too far away to be a date', () => {
    const p = parseInput('99999999999999999999999', 'seconds', 'utc', NOW);
    expect(p.ok && report(p, NOW, 'UTC')).toBe(null);
  });
});
