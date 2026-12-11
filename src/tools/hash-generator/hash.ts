// MD5, SHA-1, SHA-256 and SHA-512 with @noble/hashes (MIT, audited). Pure, so it can be tested in Node.
import { md5, sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';

export const ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

const FN = { MD5: md5, 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-512': sha512 } as const;
const CHUNK = 4 * 1024 * 1024;

function hex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Hash in 4 MB pieces, so a big file needs no second copy in memory. */
export function hashBytes(bytes: Uint8Array, algorithm: Algorithm): string {
  const h = FN[algorithm].create();
  for (let i = 0; i < bytes.length; i += CHUNK) h.update(bytes.subarray(i, i + CHUNK));
  return hex(h.digest());
}

export interface HashReport {
  hashes: { algorithm: Algorithm; hex: string }[];
  /** The algorithm whose hash equals the expected one, null if none does, undefined if nothing was expected. */
  match: Algorithm | null | undefined;
}

export function hashAll(bytes: Uint8Array, expected: string): HashReport {
  return report(
    ALGORITHMS.map((algorithm) => ({ algorithm, hex: hashBytes(bytes, algorithm) })),
    expected,
  );
}

/**
 * Hash a file read piece by piece (`read(start, end)` gives those bytes), all four hashes in one pass, so a 500 MB
 * file is never in memory whole. `onProgress` gets the share done, 0 to 1.
 */
export async function hashPieces(size: number, read: (start: number, end: number) => Promise<Uint8Array>, expected: string, onProgress: (share: number) => void = () => {}): Promise<HashReport> {
  const hs = ALGORITHMS.map((algorithm) => ({ algorithm, h: FN[algorithm].create() }));
  for (let at = 0; at < size; at += CHUNK) {
    const piece = await read(at, Math.min(size, at + CHUNK));
    for (const { h } of hs) h.update(piece);
    onProgress(Math.min(1, (at + piece.length) / size));
  }
  return report(
    hs.map(({ algorithm, h }) => ({ algorithm, hex: hex(h.digest()) })),
    expected,
  );
}

function report(hashes: HashReport['hashes'], expected: string): HashReport {
  // Accept the expected hash in any case, with spaces or colons, as tools print it.
  const want = expected.replace(/[\s:]/g, '').toLowerCase();
  const match = want === '' ? undefined : (hashes.find((h) => h.hex === want)?.algorithm ?? null);
  return { hashes, match };
}

export function formatReport(r: HashReport): string {
  const lines = r.hashes.map((h) => `${h.algorithm}: ${h.hex}`);
  if (r.match !== undefined) {
    lines.push('', r.match ? `The expected hash matches ${r.match}.` : 'The expected hash does not match any of these. The file or text is different, or the hash was copied wrongly.');
  }
  return lines.join('\n');
}
