// Unix timestamp converter. Pure, so it can be tested in Node with a fixed "now" and time zone.

export type Unit = 'auto' | 'seconds' | 'milliseconds';
export type Zone = 'local' | 'ist' | 'utc';

export type Parsed = { ok: true; ms: number; unit: string } | { ok: false };

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

/** Read a timestamp (seconds, milliseconds, microseconds or nanoseconds) or an ISO 8601 date and time. */
export function parseInput(raw: string, unit: Unit, zone: Zone, nowMs: number): Parsed {
  // "1,80,00,00,000" and "1_800_000_000" are numbers too.
  const s = raw.trim().replace(/(?<=\d)[,_](?=\d)/g, '');
  if (/^now$/i.test(s)) return { ok: true, ms: nowMs, unit: 'now' };
  if (/^-?\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s);
    const abs = Math.abs(n);
    // Auto: by size. 1e11 seconds is the year 5138, so anything bigger is a finer unit.
    if (unit === 'seconds' || (unit === 'auto' && abs < 1e11)) return { ok: true, ms: n * 1000, unit: 'seconds' };
    if (unit === 'milliseconds' || abs < 1e14) return { ok: true, ms: n, unit: 'milliseconds' };
    if (abs < 1e17) return { ok: true, ms: n / 1000, unit: 'microseconds' };
    return { ok: true, ms: n / 1e6, unit: 'nanoseconds' };
  }
  const m = ISO.exec(s);
  if (!m) return { ok: false };
  const [, y, mo, d, h = '0', mi = '0', sec = '0', frac = '', tz] = m;
  const fields = [Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec), Number((frac + '000').slice(0, 3))] as const;
  // Reject 2026-02-30 and 25:00 instead of rolling them over.
  // Date.UTC and new Date() read years 0-99 as 1900-1999, so the year is set again afterwards.
  const utc = (f: typeof fields) => {
    const d = new Date(0);
    d.setUTCFullYear(f[0], f[1], f[2]);
    return d.setUTCHours(f[3], f[4], f[5], f[6]);
  };
  const check = new Date(utc(fields));
  if (check.getUTCMonth() !== fields[1] || check.getUTCDate() !== fields[2] || fields[3] > 23 || fields[4] > 59 || fields[5] > 59) return { ok: false };
  let ms = utc(fields);
  if (tz && tz.toUpperCase() !== 'Z') {
    const sign = tz.startsWith('-') ? -1 : 1;
    const digits = tz.slice(1).replace(':', '');
    ms -= sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2))) * 60_000;
  } else if (!tz) {
    if (zone === 'ist') ms -= 330 * 60_000;
    else if (zone === 'local') {
      const d = new Date(0);
      d.setFullYear(fields[0], fields[1], fields[2]);
      ms = d.setHours(fields[3], fields[4], fields[5], fields[6]);
    }
  }
  return { ok: true, ms, unit: 'date' };
}

function relative(ms: number, nowMs: number): string {
  const diff = Math.round((ms - nowMs) / 1000);
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [365 * 86400, 'year'],
    [30 * 86400, 'month'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  if (abs === 0) return 'now';
  const [size, name] = units.find(([u]) => abs >= u) ?? [1, 'second'];
  const n = Math.floor(abs / size);
  const words = `${n} ${name}${n === 1 ? '' : 's'}`;
  return diff > 0 ? `in ${words}` : `${words} ago`;
}

const fmt = (timeZone: string) =>
  new Intl.DateTimeFormat('en-IN', { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

export function report(p: Extract<Parsed, { ok: true }>, nowMs: number, localZone: string): string | null {
  const d = new Date(p.ms);
  if (Number.isNaN(d.getTime())) return null;
  const seconds = Math.floor(p.ms / 1000);
  const lines = [
    p.unit === 'date' || p.unit === 'now' ? `Read as: a date and time` : `Read as: ${p.unit}`,
    '',
    `Unix seconds: ${seconds}`,
    `Unix milliseconds: ${Math.floor(p.ms)}`,
    `ISO 8601 (UTC): ${d.toISOString()}`,
    '',
    `UTC: ${fmt('UTC').format(d)}`,
    `India (IST): ${fmt('Asia/Kolkata').format(d)}`,
  ];
  if (localZone !== 'UTC' && localZone !== 'Asia/Kolkata' && localZone !== 'Asia/Calcutta') lines.push(`Your time zone (${localZone}): ${fmt(localZone).format(d)}`);
  lines.push('', `That is ${relative(p.ms, nowMs)}.`);
  return lines.join('\n');
}
