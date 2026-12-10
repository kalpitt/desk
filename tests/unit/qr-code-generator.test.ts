// QR code generator: every code is read back by a separate decoder (zxing-wasm) and must give the exact text.
import { describe, expect, it } from 'vitest';
import { makeGrid, QUIET, toPng, toSvg, vcardPayload, wifiPayload } from '../../src/tools/qr-code-generator/qr.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';
import { readQr } from '../support/qr.ts';

const png = (text: string, level: 'L' | 'M' | 'Q' | 'H' = 'M', scale = 6) => toPng(makeGrid(text, level), scale);

describe('QR code generator', () => {
  it('makes codes that scan back to the exact text: a link, Hindi, ₹ and emoji', async () => {
    for (const text of ['https://example.com/menu?table=4&lang=hi', TRICKY_TEXT, '12345678901234567890', 'a']) {
      expect(await readQr(png(text))).toEqual([text]);
    }
  });

  it('scans at every error correction level and size', async () => {
    for (const level of ['L', 'M', 'Q', 'H'] as const) {
      for (const scale of [6, 10, 20]) expect(await readQr(png('Desk QR test', level, scale))).toEqual(['Desk QR test']);
    }
  });

  it('writes Wi-Fi codes in the format phones read, escaping special characters', async () => {
    const text = wifiPayload('Cafe;Guest', 'pa:ss,word"1\\', 'WPA', true);
    expect(text).toBe('WIFI:T:WPA;S:Cafe\\;Guest;P:pa\\:ss\\,word\\"1\\\\;H:true;;');
    expect(wifiPayload('Open Net', 'ignored', 'nopass', false)).toBe('WIFI:T:nopass;S:Open Net;;');
    expect(await readQr(png(text))).toEqual([text]);
  });

  it('writes contact cards as vCard 3.0, escaping commas, semicolons and line breaks', async () => {
    const text = vcardPayload('Rao, Asha; Jr', ' +91 98765 43210 ', '');
    expect(text).toBe('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Rao\\, Asha\\; Jr;;;;\r\nFN:Rao\\, Asha\\; Jr\r\nTEL:+91 98765 43210\r\nEND:VCARD');
    expect(await readQr(png(text))).toEqual([text]);
  });

  it('picks the smallest code that fits and refuses text that fits in none', () => {
    expect(makeGrid('a', 'M').version).toBe(1);
    expect(makeGrid('x'.repeat(2953), 'L').version).toBe(40);
    expect(() => makeGrid('x'.repeat(2954), 'L')).toThrow();
    expect(() => makeGrid('x'.repeat(1274), 'H')).toThrow();
  });

  it('draws a PNG and an SVG of the same squares, with the light border', async () => {
    const g = makeGrid('https://example.com', 'M');
    const bytes = toPng(g, 10);
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const side = new DataView(bytes.buffer, bytes.byteOffset).getUint32(16);
    expect(side).toBe((g.size + QUIET * 2) * 10);
    const svg = toSvg(g);
    expect(svg).toContain(`viewBox="0 0 ${g.size + QUIET * 2} ${g.size + QUIET * 2}"`);
    expect(svg).not.toMatch(/<script|on\w+=/i);
    // Every dark square in the grid is covered by the path, and nothing else.
    let dark = 0;
    for (const m of svg.matchAll(/h(\d+)v1/g)) dark += Number(m[1]);
    expect(dark).toBe(g.cells.reduce((n, c) => n + c, 0));
  });
});
