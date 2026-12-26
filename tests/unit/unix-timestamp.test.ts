// Unix timestamp converter: exact conversions with a fixed "now".
import { describe, expect, it } from 'vitest';
import { parseInput, report } from '../../src/tools/unix-timestamp/time.ts';

const NOW = 1_800_000_000_000; // 2027-01-15 08:00:00 UTC
const ms = (s: string, unit: 'auto' | 'seconds' | 'milliseconds' = 'auto', zone: 'local' | 'ist' | 'utc' = 'utc') => {
  const p = parseInput(s, unit, zone, NOW);
  return p.ok ? p.ms : null;
};

describe('unix timestamp', () => {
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
});
