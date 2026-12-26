// Extract ZIP: real outcomes. Files come out byte for byte with their own names; damaged, locked and hostile ZIPs
// are refused before anything is unpacked. Every ZIP is made up here (AGENTS.md rule 3).
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { LIMITS, listZip, safeText, unpack } from '../../src/tools/extract-zip/unzip.ts';
import { hostileFiles, makeZipBomb } from '../fixtures/hostile.ts';
import { makeZip } from '../support/zip.ts';

const original = { ...LIMITS };
afterEach(() => Object.assign(LIMITS, original));

function errorOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof ToolError) return e.code;
    throw e;
  }
  return 'no error';
}

function unpackAll(zip: Uint8Array): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for (const e of listZip(zip, 0).files) if (!e.leftOut) out[e.path] = unpack(zip, e, 0);
  return out;
}

const dec = (b: Uint8Array) => new TextDecoder().decode(b);

describe('unpacking', () => {
  it('gives back every file byte for byte, with Hindi names, folders and ₹ text', () => {
    const big = new Uint8Array(3_000_000);
    for (let i = 0; i < big.length; i++) big[i] = (i * 7919) % 251;
    const zip = zipSync({
      'वेतन/पर्ची ₹.txt': strToU8('वेतन पर्ची ₹1,00,000.50'),
      'docs/sub/': {},
      'docs/sub/data.bin': [big, { level: 6 }],
      'stored.txt': [strToU8('kept as is'), { level: 0 }],
      'empty.txt': new Uint8Array(),
    });
    const listing = listZip(zip, 0);
    expect(listing.files.map((f) => f.path)).toEqual(['वेतन/पर्ची ₹.txt', 'docs/sub/data.bin', 'stored.txt', 'empty.txt']);
    expect(listing.files.map((f) => f.name)).toEqual(['पर्ची ₹.txt', 'data.bin', 'stored.txt', 'empty.txt']);
    expect(listing.folders).toBe(3); // वेतन, docs, docs/sub
    const out = unpackAll(zip);
    expect(dec(out['वेतन/पर्ची ₹.txt']!)).toBe('वेतन पर्ची ₹1,00,000.50');
    expect(out['docs/sub/data.bin']).toEqual(big);
    expect(dec(out['stored.txt']!)).toBe('kept as is');
    expect(out['empty.txt']!.length).toBe(0);
  });

  it('drops folder parts from names, backslashes included, and strips characters that could hide an extension', () => {
    const zip = makeZip([{ name: 'a\\b\\photo‮gpj.exe', data: 'x' }]);
    const f = listZip(zip, 0).files[0]!;
    expect(f.path).toBe('a/b/photogpj.exe');
    expect(f.name).toBe('photogpj.exe');
    expect(safeText('ok\u0000‎⁦name')).toBe('okname');
  });
});

describe('refusing bad ZIPs', () => {
  it('stops the ZIP bomb from the hostile set before inflating it', () => {
    expect(errorOf(() => listZip(makeZipBomb(), 0))).toBe('zip-bomb');
  });

  it('every file from the hostile set gets a plain refusal, never a crash', () => {
    for (const f of hostileFiles()) {
      expect(['damaged', 'zip-bomb'], f.name).toContain(errorOf(() => unpackAll(f.bytes)));
    }
  });
});
