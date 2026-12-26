// JWT decoder: made-up tokens built in the test, decoded exactly, with times and problem positions.
import { describe, expect, it } from 'vitest';
import { decodeJwt, relative } from '../../src/tools/jwt-decoder/jwt.ts';

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (payload: unknown, header: unknown = { alg: 'HS256', typ: 'JWT' }) => `${b64url(header)}.${b64url(payload)}.c2lnbmF0dXJl`;
const NOW = 1_800_000_000; // 2027-01-15 08:00:00 UTC

describe('JWT decoder', () => {
  it('shows the header and payload as formatted JSON, with Hindi and ₹ intact', () => {
    const r = decodeJwt(token({ sub: 'user-1', name: 'किताब ₹500' }), NOW);
    expect(r.ok).toBe(true);
    const report = r.ok ? r.report : '';
    expect(report).toContain('Header\n{\n  "alg": "HS256",\n  "typ": "JWT"\n}');
    expect(report).toContain('"name": "किताब ₹500"');
    expect(report).toContain('Signature: not checked.');
    expect(report).not.toContain('Times');
  });

  it('shows long IDs digit for digit, and escaped letters as letters', () => {
    const payload = Buffer.from('{"id":12345678901234567890,"rate":1.10,"name":"\\u0915"}').toString('base64url');
    const r = decodeJwt(`${b64url({ alg: 'none' })}.${payload}.`, NOW);
    expect(r.ok && r.report).toContain('{\n  "id": 12345678901234567890,\n  "rate": 1.10,\n  "name": "क"\n}');
  });

  it('shows times in UTC and IST, relative to now, and says whether the token expired', () => {
    const r = decodeJwt(`Bearer ${token({ iat: NOW - 7200, exp: NOW - 3600 })}`, NOW);
    const report = r.ok ? r.report : '';
    expect(report).toContain('Issued (iat): 2027-01-15 06:00:00 UTC');
    expect(report).toContain('IST), 2 hours ago');
    expect(report).toContain('Expires (exp): 2027-01-15 07:00:00 UTC');
    expect(report).toContain('This token has expired.');
    const later = decodeJwt(token({ exp: NOW + 86400 * 3 }), NOW);
    expect(later.ok && later.report).toContain('in 3 days');
    expect(later.ok && later.report).toContain('This token has not expired yet.');
  });

  it('words relative times with the largest whole unit', () => {
    expect(relative(NOW, NOW)).toBe('in 0 seconds');
    expect(relative(NOW - 61, NOW)).toBe('1 minute ago');
    expect(relative(NOW + 400 * 86400, NOW)).toBe('in 1 year');
  });

  it('points at the problem in a broken or encrypted token', () => {
    expect(decodeJwt('abc.def', NOW)).toEqual({ ok: false, at: 7 });
    expect(decodeJwt('a.b.c.d.e', NOW)).toEqual({ ok: false, at: 5 });
    const t = token({ a: 1 });
    const dot = t.indexOf('.');
    expect(decodeJwt(`${t.slice(0, dot + 2)}*${t.slice(dot + 3)}`, NOW)).toEqual({ ok: false, at: dot + 2 });
    // Valid Base64 that is not JSON.
    expect(decodeJwt(`${Buffer.from('not json').toString('base64url')}.e30.x`, NOW)).toEqual({ ok: false, at: 0 });
  });
});
