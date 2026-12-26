// QR code generator: every code is read back by a separate decoder (zxing-wasm) and must give the exact text.
import { describe, expect, it } from 'vitest';
import { makeGrid, toPng } from '../../src/tools/qr-code-generator/qr.ts';
import { TRICKY_TEXT } from '../fixtures/hostile.ts';
import { readQr } from '../support/qr.ts';

const png = (text: string, level: 'L' | 'M' | 'Q' | 'H' = 'M', scale = 6) => toPng(makeGrid(text, level), scale);

describe('QR code generator', () => {
  it('makes codes that scan back to the exact text: a link, Hindi, ₹ and emoji', async () => {
    for (const text of ['https://example.com/menu?table=4&lang=hi', TRICKY_TEXT, '12345678901234567890', 'a']) {
      expect(await readQr(png(text))).toEqual([text]);
    }
  });
});
