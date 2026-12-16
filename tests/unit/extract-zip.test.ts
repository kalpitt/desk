// Extract ZIP: real outcomes. Files come out byte for byte with their own names; damaged, locked and hostile ZIPs
// are refused before anything is unpacked. Every ZIP is made up here (AGENTS.md rule 3).
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { crc32 } from '../../src/shell/crc32.ts';
import { LIMITS, listZip, safeText, shortName, unpack, unpackBlob, type ZipSource } from '../../src/tools/extract-zip/unzip.ts';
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

describe('crc32', () => {
  it('matches the standard check value', () => {
    expect(crc32(strToU8('123456789'))).toBe(0xcbf43926);
    expect(crc32(strToU8('6789'), crc32(strToU8('12345')))).toBe(0xcbf43926);
  });
});

describe('unpacking', () => {
  it('unpacks a big file straight into a Blob in 8 MB pieces, byte for byte, with its kind read from the first bytes', async () => {
    const big = new Uint8Array(17 * 1024 * 1024 + 5);
    for (let i = 0; i < big.length; i++) big[i] = (i * 7) % 249;
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const level of [0, 6] as const) {
      const zip = zipSync({ 'big.png': [big, { level }] });
      const e = listZip(zip, 0).files[0]!;
      const heads: number[] = [];
      const blob = unpackBlob(zip, e, 0, (head) => {
        heads.push(head.length);
        return head[0] === 0x89 ? 'image/png' : 'application/octet-stream';
      });
      expect(blob.type).toBe('image/png');
      expect(heads).toEqual([4096]);
      expect(blob.size).toBe(big.length);
      expect(Buffer.compare(new Uint8Array(await blob.arrayBuffer()), big)).toBe(0);
    }
    const tiny = zipSync({ 'a.txt': strToU8('₹ हिंदी') });
    const blob = unpackBlob(tiny, listZip(tiny, 0).files[0]!, 0, () => 'application/octet-stream');
    expect(dec(new Uint8Array(await blob.arrayBuffer()))).toBe('₹ हिंदी');
  }, 60_000);

  it('a damaged file is refused by the Blob path too, not handed over broken', () => {
    const zip = zipSync({ 'x.bin': [new Uint8Array(100_000).fill(3), { level: 6 }] });
    const e = listZip(zip, 0).files[0]!;
    expect(errorOf(() => unpackBlob(zip, { ...e, crc: (e.crc ^ 1) >>> 0 }, 0, () => 'x'))).toBe('damaged');
    expect(errorOf(() => unpackBlob(zip, { ...e, size: e.size - 1 }, 0, () => 'x'))).toBe('damaged');
    expect(errorOf(() => unpackBlob(zip, { ...e, size: e.size + 1 }, 0, () => 'x'))).toBe('damaged');
  });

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

  it('reports progress in packed bytes as it goes', () => {
    const data = new Uint8Array(200_000);
    let x = 1;
    for (let i = 0; i < data.length; i++) data[i] = (x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 24;
    const zip = makeZip([{ name: 'a.bin', data }]);
    const e = listZip(zip, 0).files[0]!;
    const seen: number[] = [];
    unpack(zip, e, 0, (n) => seen.push(n));
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.at(-1)).toBe(e.packedSize);
  });

  it('reads old-style names: code page 437, unflagged UTF-8 from the Mac, and the Unicode name field', () => {
    const cp = new Uint8Array([0x63, 0x61, 0x66, 0x82, 0x2e, 0x74, 0x78, 0x74]); // "café.txt" in code page 437
    const mac = new TextEncoder().encode('नमस्ते.txt');
    const oldName = new TextEncoder().encode('_____.txt');
    const unicode = new TextEncoder().encode('श्री.txt');
    const extra = Buffer.alloc(9 + unicode.length);
    extra.writeUInt16LE(0x7075, 0);
    extra.writeUInt16LE(5 + unicode.length, 2);
    extra.writeUInt8(1, 4);
    extra.writeUInt32LE(crc32(oldName), 5);
    extra.set(unicode, 9);
    const zip = makeZip([
      { name: cp, data: 'a', utf8: false },
      { name: mac, data: 'b', utf8: false },
      { name: oldName, data: 'c', utf8: false, extra },
    ]);
    expect(listZip(zip, 0).files.map((f) => f.path)).toEqual(['café.txt', 'नमस्ते.txt', 'श्री.txt']);
  });

  it('reads ZIP64 sizes', () => {
    const data = 'sixty-four';
    const packed = makeZip([{ name: 'x.txt', data, method: 0 }]);
    const real = listZip(packed, 0).files[0]!;
    const extra = Buffer.alloc(4 + 16);
    extra.writeUInt16LE(0x0001, 0);
    extra.writeUInt16LE(16, 2);
    extra.writeBigUInt64LE(BigInt(real.size), 4);
    extra.writeBigUInt64LE(BigInt(real.packedSize), 12);
    const zip = makeZip([{ name: 'x.txt', data, method: 0, size: 0xffffffff, packedSize: 0xffffffff, extra }]);
    expect(dec(unpackAll(zip)['x.txt']!)).toBe(data);
  });

  it('drops folder parts from names, backslashes included, and strips characters that could hide an extension', () => {
    const zip = makeZip([{ name: 'a\\b\\photo‮gpj.exe', data: 'x' }]);
    const f = listZip(zip, 0).files[0]!;
    expect(f.path).toBe('a/b/photogpj.exe');
    expect(f.name).toBe('photogpj.exe');
    expect(safeText('ok\u0000‎⁦name')).toBe('okname');
  });

  it('shortens very long names to 80 letters, keeping the extension', () => {
    const long = `${'पर्ची'.repeat(40)}.txt`;
    const zip = makeZip([{ name: `folder/${long}`, data: 'x' }]);
    const f = listZip(zip, 0).files[0]!;
    expect(f.path).toBe(`folder/${long}`);
    expect(f.name.endsWith('.txt')).toBe(true);
    expect(Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(f.name)).length).toBe(80);
    expect(shortName('short.txt')).toBe('short.txt');
  });

  it('leaves out the Mac\'s hidden files', () => {
    const zip = makeZip([
      { name: 'pics/a.txt', data: 'a' },
      { name: '__MACOSX/pics/._a.txt', data: 'junk' },
      { name: 'pics/.DS_Store', data: 'junk' },
    ]);
    const listing = listZip(zip, 0);
    expect(listing.files.map((f) => f.path)).toEqual(['pics/a.txt']);
    expect(listing.folders).toBe(1);
  });

  it('lists links and unknown packing methods as left out, without unpacking them', () => {
    const zip = makeZip([
      { name: 'ok.txt', data: 'fine' },
      { name: 'link', data: '/etc/passwd', method: 0, madeBy: 3, external: (0o120777 << 16) >>> 0 },
      { name: 'bz.bin', data: 'BZh91AY', method: 12 },
    ]);
    const files = listZip(zip, 0).files;
    expect(files.map((f) => [f.path, f.leftOut])).toEqual([['ok.txt', undefined], ['link', 'link'], ['bz.bin', 'method']]);
    expect(Object.keys(unpackAll(zip))).toEqual(['ok.txt']);
  });

  it('an empty ZIP has no files and no folders', () => {
    expect(listZip(zipSync({}), 0)).toEqual({ files: [], folders: 0 });
  });
});

describe('reading the ZIP in pieces', () => {
  /** A source that keeps a log of every read, like the chosen file read with FileReaderSync in the worker. */
  function logged(zip: Uint8Array): { src: ZipSource; reads: [number, number][] } {
    const reads: [number, number][] = [];
    return { reads, src: { size: zip.length, read: (at, len) => (reads.push([at, len]), zip.slice(at, at + len)) } };
  }

  it('lists a ZIP by reading only its end, its list of items and each item\'s header, not the packed data', () => {
    // 3 MB of packed data (random bytes do not shrink) behind 3 small files.
    const noise = Uint8Array.from({ length: 3_000_000 }, (_, i) => (i * 2654435761) >>> 24);
    const zip = zipSync({ 'big.bin': [noise, { level: 0 }], 'a.txt': strToU8('₹ 500'), 'b/नमस्ते.txt': strToU8('नमस्ते') });
    const { src, reads } = logged(zip);
    const listing = listZip(src, 0);
    expect(listing.files.map((f) => f.path)).toEqual(['big.bin', 'a.txt', 'b/नमस्ते.txt']);
    const bytesRead = reads.reduce((n, [, len]) => n + len, 0);
    expect(bytesRead).toBeLessThan(70_000 + 1_000);
    // Unpacking reads the packed data in blocks of at most 1 MB, and gives every byte back.
    reads.length = 0;
    const big = listing.files[0]!;
    expect(unpack(src, big, 0)).toEqual(noise);
    expect(Math.max(...reads.map(([, len]) => len))).toBeLessThanOrEqual(1024 * 1024);
    expect(reads.reduce((n, [, len]) => n + len, 0)).toBe(big.packedSize);
    expect(dec(unpack(src, listing.files[2]!, 0))).toBe('नमस्ते');
  });

  it('refuses a list of items bigger than the limit before reading it', () => {
    const zip = zipSync({ 'a.txt': strToU8('a') });
    LIMITS.maxDirectoryBytes = 10;
    const { src, reads } = logged(zip);
    expect(errorOf(() => listZip(src, 0))).toBe('too-complex');
    expect(reads).toHaveLength(1); // the end of the file only
  });

  it('a source that gives back fewer bytes than asked (the file changed on disk) is damaged', () => {
    const zip = zipSync({ 'a.txt': strToU8('hello ₹') });
    const e = listZip(zip, 0).files[0]!;
    const short: ZipSource = { size: zip.length, read: (at, len) => zip.slice(at, at + len - 1) };
    expect(errorOf(() => unpack(short, e, 0))).toBe('damaged');
  });
});

describe('refusing bad ZIPs', () => {
  it('stops the ZIP bomb from the hostile set before inflating it', () => {
    expect(errorOf(() => listZip(makeZipBomb(), 0))).toBe('zip-bomb');
  });

  it('stops many small files that each grow hundreds of times over (each under the one-file floor)', () => {
    const files: Record<string, [Uint8Array, { level: 9 }]> = {};
    const zeros = new Uint8Array(999_999);
    for (let i = 0; i < 30; i++) files[`part-${i}.bin`] = [zeros, { level: 9 }];
    const zip = zipSync(files);
    expect(errorOf(() => listZip(zip, 0))).toBe('zip-bomb');
    // The same files with real text in them (which packs about 3 to 10 times smaller) open fine.
    const text = strToU8('वेतन पर्ची ₹1,00,000.50, Asha Rao, March. '.repeat(40));
    const ok: Record<string, Uint8Array> = {};
    for (let i = 0; i < 30; i++) ok[`note-${i}.txt`] = text;
    expect(listZip(zipSync(ok), 0).files).toHaveLength(30);
  });

  it('stops items that share packed data (overlapping ZIP bomb)', () => {
    const zip = makeZip([{ name: 'a.txt', data: 'same bytes' }, { name: 'b.txt', data: 'same bytes', sameAs: 0 }]);
    expect(errorOf(() => listZip(zip, 0))).toBe('zip-bomb');
  });

  it('stops a ZIP whose files add up to more than the total limit', () => {
    LIMITS.maxTotalBytes = 1_000;
    const zip = makeZip([{ name: 'a', data: 'x'.repeat(600), method: 0 }, { name: 'b', data: 'y'.repeat(600), method: 0 }]);
    expect(errorOf(() => listZip(zip, 0))).toBe('zip-bomb');
    LIMITS.maxTotalBytes = 1_200;
    expect(listZip(zip, 0).files.length).toBe(2);
  });

  it('stops a ZIP with more items than the limit', () => {
    LIMITS.maxEntries = 2;
    const zip = makeZip([{ name: 'a', data: '1' }, { name: 'b', data: '2' }, { name: 'c', data: '3' }]);
    expect(errorOf(() => listZip(zip, 0))).toBe('too-complex');
  });

  it('a file that unpacks to more than its stated size is damaged, caught after one small chunk', () => {
    const data = new Uint8Array(5_000_000);
    const zip = makeZip([{ name: 'liar.bin', data, size: 100 }]);
    const e = listZip(zip, 0).files[0]!;
    expect(errorOf(() => unpack(zip, e, 0))).toBe('damaged');
  });

  it('a wrong checksum, a short file or a cut-off ZIP is damaged', () => {
    const crcZip = makeZip([{ name: 'a.txt', data: 'hello', crc: 1234 }]);
    expect(errorOf(() => unpackAll(crcZip))).toBe('damaged');
    const shortZip = makeZip([{ name: 'a.txt', data: 'hello', size: 50 }]);
    expect(errorOf(() => unpackAll(shortZip))).toBe('damaged');
    const good = zipSync({ 'a.txt': strToU8('hello world '.repeat(100)) });
    for (const cut of [4, 30, 60, good.length - 30, good.length - 1]) {
      expect(errorOf(() => unpackAll(good.subarray(0, cut)))).toBe('damaged');
    }
  });

  it('a password-protected ZIP is locked', () => {
    const zip = makeZip([{ name: 'secret.txt', data: 'xxxx', flags: 1 }]);
    expect(errorOf(() => listZip(zip, 0))).toBe('locked');
  });

  it('every file from the hostile set gets a plain refusal, never a crash', () => {
    for (const f of hostileFiles()) {
      expect(['damaged', 'zip-bomb'], f.name).toContain(errorOf(() => unpackAll(f.bytes)));
    }
  });
});
