// Hash generator: results must equal Node's own crypto for made-up text and bytes.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashAll, hashBytes } from '../../src/tools/hash-generator/hash.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

const node = (alg: string, b: Uint8Array) => createHash(alg).update(b).digest('hex');
const NODE_NAME = { MD5: 'md5', 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-512': 'sha512' } as const;

describe('hash generator', () => {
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
});
