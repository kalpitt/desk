// Base64: round trips for made-up text and bytes, both alphabets, and exact problem positions.
import { describe, expect, it } from 'vitest';
import { asUtf8, decodeBase64, encodeBytes, encodeText } from '../../src/tools/base64/base64.ts';
import { hostileFiles, TRICKY_TEXT } from '../fixtures/hostile.ts';

const decodeText = (s: string) => {
  const r = decodeBase64(s);
  if (!r.ok) throw new Error(`not Base64 at ${r.at}`);
  return asUtf8(r.bytes);
};

describe('base64', () => {
  it('encodes UTF-8 exactly like Node, and Hindi and ₹ round-trip', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'Hello, world', TRICKY_TEXT, 'किताब ₹500']) {
      expect(encodeText(s, false)).toBe(Buffer.from(s, 'utf8').toString('base64'));
      expect(encodeText(s, true)).toBe(Buffer.from(s, 'utf8').toString('base64url'));
      expect(decodeText(encodeText(s, false))).toBe(s);
      expect(decodeText(encodeText(s, true))).toBe(s);
    }
  });

  it('every hostile file comes back byte for byte, and none of them passes for Base64 text by crashing', () => {
    for (const f of hostileFiles()) {
      for (const urlSafe of [false, true]) {
        const r = decodeBase64(encodeBytes(f.bytes, urlSafe));
        expect(r.ok && Buffer.from(r.bytes).equals(Buffer.from(f.bytes)), f.name).toBe(true);
      }
      // Decoding the file itself: only the empty one is valid Base64, the others name a position inside the text.
      const text = new TextDecoder().decode(f.bytes);
      const raw = decodeBase64(text);
      if (f.name === 'empty.pdf') expect(raw.ok).toBe(true);
      else expect(!raw.ok && raw.at >= 0 && raw.at < text.length, f.name).toBe(true);
    }
  });

  it('keeps a byte order mark when the decoded bytes are text', () => {
    expect(asUtf8(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]))).toBe('\uFEFFa');
  });

  it('encodes every byte value and big buffers', () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(encodeBytes(all, false)).toBe(Buffer.from(all).toString('base64'));
    const big = Uint8Array.from({ length: 3_000_001 }, (_, i) => (i * 31) % 256);
    expect(encodeBytes(big, false)).toBe(Buffer.from(big).toString('base64'));
  });

  it('decodes with spaces, line breaks and missing padding, in either alphabet', () => {
    expect(decodeText('4KSV4KS/4KSk\r\n4KS+4KSs')).toBe('किताब');
    expect(decodeText('aGk')).toBe('hi');
    expect(decodeText('_-8')).toBe(null);
    const r = decodeBase64('_-8');
    expect(r.ok && [...r.bytes]).toEqual([0xff, 0xef]);
  });

  it('reports the position of the first character that is not Base64', () => {
    expect(decodeBase64('aGVs bG8h')).toMatchObject({ ok: true });
    expect(decodeBase64('aGVs*bG8h')).toEqual({ ok: false, at: 4 });
    expect(decodeBase64('aGk=x')).toEqual({ ok: false, at: 4 });
    expect(decodeBase64('a')).toEqual({ ok: false, at: 1 });
    expect(decodeBase64('aG===')).toEqual({ ok: false, at: 5 });
  });

  it('tells text from binary', () => {
    expect(asUtf8(new Uint8Array([0xe2, 0x82, 0xb9]))).toBe('₹');
    expect(asUtf8(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(null);
  });
});
