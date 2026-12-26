// JWT decoder: made-up tokens built in the test, decoded exactly, with times and problem positions.
import { describe, expect, it } from 'vitest';
import { decodeJwt } from '../../src/tools/jwt-decoder/jwt.ts';

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (payload: unknown, header: unknown = { alg: 'HS256', typ: 'JWT' }) => `${b64url(header)}.${b64url(payload)}.c2lnbmF0dXJl`;
const NOW = 1_800_000_000; // 2027-01-15 08:00:00 UTC

describe('JWT decoder', () => {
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
