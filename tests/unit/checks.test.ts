import { describe, expect, it } from 'vitest';
import { BANNED, BANNED_FILES } from '../../scripts/checks/licence-rules.ts';
import { ALLOWED, spdxAllowed } from '../../scripts/checks/licenses.ts';

describe('licence expressions', () => {
  const ok = (id: string) => ALLOWED.has(id);
  it('rejects copyleft, unknown and AND with a disallowed part', () => {
    expect(spdxAllowed('GPL-3.0', ok)).toBe(false);
    expect(spdxAllowed('AGPL-3.0-only', ok)).toBe(false);
    expect(spdxAllowed('UNKNOWN', ok)).toBe(false);
    expect(spdxAllowed('MIT AND LGPL-2.1', ok)).toBe(false);
    expect(spdxAllowed('OFL-1.1', ok)).toBe(false);
  });
});

describe('licence rules', () => {
  it('bans MuPDF, Ghostscript, heic2any and old AVIF builds by name, and GPL-based Liberation fonts by file', () => {
    for (const name of ['mupdf', 'mupdf-wasm', 'ghostscript-wasm', '@jsquash/avif', 'heic2any', 'node_modules/x/node_modules/mupdf']) expect(BANNED.test(name), name).toBe(true);
    for (const name of ['pdfjs-dist', 'libheif-js', '@cantoo/pdf-lib']) expect(BANNED.test(name), name).toBe(false);
    expect(BANNED_FILES.test('node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')).toBe(true);
    expect(BANNED_FILES.test('node_modules/pdfjs-dist/standard_fonts/FoxitSans.pfb')).toBe(false);
  });
});
