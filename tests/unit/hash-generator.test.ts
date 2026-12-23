// Hash generator: results must equal Node's own crypto for made-up text and bytes.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { formatReport, hashAll, hashBytes, hashPieces } from '../../src/tools/hash-generator/hash.ts';
import { hostileFiles, TRICKY_TEXT } from '../fixtures/hostile.ts';

const node = (alg: string, b: Uint8Array) => createHash(alg).update(b).digest('hex');
const NODE_NAME = { MD5: 'md5', 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-512': 'sha512' } as const;

describe('hash generator', () => {
  it('matches Node crypto for empty, Hindi, ₹ and emoji text', () => {
    for (const s of ['', 'abc', TRICKY_TEXT, 'किताब ₹500\n']) {
      const b = new TextEncoder().encode(s);
      for (const [alg, n] of Object.entries(NODE_NAME)) expect(hashBytes(b, alg as keyof typeof NODE_NAME), `${alg} ${s}`).toBe(node(n, b));
    }
  });

  it('matches Node crypto for every hostile file, whatever is in it', () => {
    for (const f of hostileFiles()) {
      const got = Object.fromEntries(hashAll(f.bytes, '').hashes.map((h) => [h.algorithm, h.hex]));
      expect(got, f.name).toEqual(Object.fromEntries(Object.entries(NODE_NAME).map(([alg, n]) => [alg, node(n, f.bytes)])));
    }
  });

  it('matches Node crypto for a 9 MB buffer hashed in pieces', () => {
    const b = Uint8Array.from({ length: 9_000_001 }, (_, i) => (i * 7) % 251);
    expect(hashBytes(b, 'SHA-256')).toBe(node('sha256', b));
    expect(hashBytes(b, 'MD5')).toBe(node('md5', b));
  });

  it('a file read piece by piece gives every hash exactly as Node, across piece edges, and reports progress', async () => {
    const b = Uint8Array.from({ length: 9_000_001 }, (_, i) => (i * 13) % 251);
    const reads: [number, number][] = [];
    const shares: number[] = [];
    const r = await hashPieces(
      b.length,
      async (start, end) => {
        reads.push([start, end]);
        return b.slice(start, end);
      },
      node('sha512', b),
      (s) => shares.push(s),
    );
    for (const h of r.hashes) expect(h.hex, h.algorithm).toBe(node(NODE_NAME[h.algorithm], b));
    expect(r.match).toBe('SHA-512');
    // Three pieces of at most 4 MB: the file is never read whole.
    expect(reads.length).toBe(3);
    for (const [start, end] of reads) expect(end - start).toBeLessThanOrEqual(4 * 1024 * 1024);
    expect(shares.at(-1)).toBe(1);
    const empty = await hashPieces(0, async () => new Uint8Array(), '');
    expect(empty.hashes.find((h) => h.algorithm === 'MD5')?.hex).toBe(node('md5', new Uint8Array()));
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
