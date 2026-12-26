// JWT decoder: shows the header and payload of a JSON Web Token and its times in plain words.
// It never checks the signature (that needs the key). Our own few lines, no library. Pure, so it can be tested.

import { processJson, readableStrings } from '../json-formatter/json.ts';

export type JwtResult = { ok: true; report: string } | { ok: false; at: number };

const TIME_CLAIMS: Record<string, string> = { exp: 'Expires', nbf: 'Not valid before', iat: 'Issued' };

/** Decode one base64url part (no padding, - and _) as UTF-8 JSON. On failure, the position of the problem. */
function part(start: number, s: string): { ok: true; json: unknown; shown: string } | { ok: false; at: number } {
  const bad = s.search(/[^A-Za-z0-9_-]/);
  if (bad !== -1) return { ok: false, at: start + bad };
  if (s.length % 4 === 1) return { ok: false, at: start + s.length };
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    // Shown from the text itself: a parsed 12345678901234567890 would already be rounded to ...68000.
    const shown = processJson(text, 'format', '  ');
    if (!shown.ok) return { ok: false, at: start };
    return { ok: true, json: JSON.parse(text) as unknown, shown: readableStrings(shown.text) };
  } catch {
    return { ok: false, at: start };
  }
}

/** "3 hours ago", "in 2 days": the largest whole unit. */
export function relative(seconds: number, now: number): string {
  const diff = seconds - now;
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [365 * 86400, 'year'],
    [30 * 86400, 'month'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  const [size, name] = units.find(([u]) => abs >= u) ?? [1, 'second'];
  const n = Math.floor(abs / size);
  const words = `${n} ${name}${n === 1 ? '' : 's'}`;
  return diff >= 0 ? `in ${words}` : `${words} ago`;
}

function when(seconds: number, now: number): string {
  const d = new Date(seconds * 1000);
  if (Number.isNaN(d.getTime())) return `${seconds} (not a valid time)`;
  const utc = d.toISOString().replace('.000Z', ' UTC').replace('T', ' ');
  const ist = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'medium' }).format(d);
  return `${utc} (${ist} IST), ${relative(seconds, now)}`;
}

export function decodeJwt(input: string, now = Math.floor(Date.now() / 1000)): JwtResult {
  // Allow "Bearer " in front and spaces around, as copied from a request header.
  const lead = input.match(/^\s*(?:Bearer\s+)?/i)?.[0].length ?? 0;
  const token = input.slice(lead).trimEnd();
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, at: lead + (parts.length > 3 ? token.split('.', 3).join('.').length : token.length) };
  const [h = '', p = ''] = parts;
  const header = part(lead, h);
  if (!header.ok) return header;
  const payload = part(lead + h.length + 1, p);
  if (!payload.ok) return payload;
  const lines = ['Header', header.shown, '', 'Payload', payload.shown];
  if (payload.json && typeof payload.json === 'object') {
    const claims = payload.json as Record<string, unknown>;
    const times = Object.entries(TIME_CLAIMS).filter(([k]) => typeof claims[k] === 'number');
    if (times.length > 0) {
      lines.push('', 'Times');
      for (const [k, label] of times) lines.push(`${label} (${k}): ${when(claims[k] as number, now)}`);
      const exp = claims.exp;
      if (typeof exp === 'number') lines.push(exp < now ? 'This token has expired.' : 'This token has not expired yet.');
    }
  }
  lines.push('', 'Signature: not checked. Anyone can make a token that decodes like this one; only the key proves it is genuine.');
  return { ok: true, report: lines.join('\n') };
}
