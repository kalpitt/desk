// Hash generator: results must equal Node's own crypto for made-up text and bytes.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { formatReport, hashAll, hashBytes } from '../../src/tools/hash-generator/hash.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';

const node = (alg: string, b: Uint8Array) => createHash(alg).update(b).digest('hex');
const NODE_NAME = { MD5: 'md5', 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-512': 'sha512' } as const;

describe('hash generator', () => {
  it('matches Node crypto for empty, Hindi, ₹ and emoji text', () => {
    for (const s of ['', 'abc', TRICKY_TEXT, 'किताब ₹500\n']) {
      const b = new TextEncoder().encode(s);
      for (const [alg, n] of Object.entries(NODE_NAME)) expect(hashBytes(b, alg as keyof typeof NODE_NAME), `${alg} ${s}`).toBe(node(n, b));
    }
  });

  it('matches Node crypto for a 9 MB buffer hashed in pieces', () => {
    const b = Uint8Array.from({ length: 9_000_001 }, (_, i) => (i * 7) % 251);
    expect(hashBytes(b, 'SHA-256')).toBe(node('sha256', b));
    expect(hashBytes(b, 'MD5')).toBe(node('md5', b));
  });

  it('finds which algorithm an expected hash matches, in any format', () => {
    const b = new TextEncoder().encode('desk');
    const sha = node('sha256', b);
    const spaced = sha.toUpperCase().match(/../g)?.join(':') ?? '';
    expect(hashAll(b, spaced).match).toBe('SHA-256');
    expect(hashAll(b, node('md5', b)).match).toBe('MD5');
    expect(hashAll(b, 'deadbeef').match).toBe(null);
    expect(hashAll(b, '  ').match).toBe(undefined);
    expect(formatReport(hashAll(b, 'deadbeef'))).toContain('does not match any of these');
  });
});
