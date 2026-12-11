import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { BANNED, BANNED_FILES, NODE_BUILTINS, needsLgpl, packageOf } from '../../scripts/checks/licence-rules.ts';
import { ALLOWED, spdxAllowed } from '../../scripts/checks/licenses.ts';
import addWasm from '../../src/tools/_test-echo/add.wasm';
import { similarity, toolText } from '../../scripts/checks/similarity.ts';
import { pointsToDesk } from '../../scripts/checks/redirect.ts';

describe('licence expressions', () => {
  const ok = (id: string) => ALLOWED.has(id);
  it('accepts allowed licences and OR choices that include one', () => {
    expect(spdxAllowed('MIT', ok)).toBe(true);
    expect(spdxAllowed('(MIT OR GPL-3.0)', ok)).toBe(true);
    expect(spdxAllowed('MIT OR Apache-2.0', ok)).toBe(true);
  });
  it('rejects copyleft, unknown and AND with a disallowed part', () => {
    expect(spdxAllowed('GPL-3.0', ok)).toBe(false);
    expect(spdxAllowed('AGPL-3.0-only', ok)).toBe(false);
    expect(spdxAllowed('UNKNOWN', ok)).toBe(false);
    expect(spdxAllowed('MIT AND LGPL-2.1', ok)).toBe(false);
    expect(spdxAllowed('OFL-1.1', ok)).toBe(false);
  });
});

describe('licence rules', () => {
  it('LGPL is a separate category: never plain-allowed, and never wins over a permissive choice', () => {
    expect(needsLgpl('LGPL-3.0')).toBe(true);
    expect(needsLgpl('LGPL-2.1-or-later')).toBe(true);
    expect(needsLgpl('(MIT OR LGPL-3.0)')).toBe(false);
    expect(needsLgpl('MIT AND LGPL-2.1-only')).toBe(true);
    expect(needsLgpl('GPL-3.0')).toBe(false);
    expect(needsLgpl('AGPL-3.0-only')).toBe(false);
    expect(needsLgpl('LGPL-3.0 AND GPL-3.0')).toBe(false);
    expect(spdxAllowed('LGPL-3.0', (id) => ALLOWED.has(id))).toBe(false);
  });
  it('bans MuPDF, Ghostscript, heic2any and old AVIF builds by name, and GPL-based Liberation fonts by file', () => {
    for (const name of ['mupdf', 'mupdf-wasm', 'ghostscript-wasm', '@jsquash/avif', 'heic2any', 'node_modules/x/node_modules/mupdf']) expect(BANNED.test(name), name).toBe(true);
    for (const name of ['pdfjs-dist', 'libheif-js', '@cantoo/pdf-lib']) expect(BANNED.test(name), name).toBe(false);
    expect(BANNED_FILES.test('node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')).toBe(true);
    expect(BANNED_FILES.test('node_modules/pdfjs-dist/standard_fonts/FoxitSans.pfb')).toBe(false);
  });
  it('finds the right package for nested dependencies', () => {
    expect(packageOf('node_modules/@cantoo/pdf-lib/dist/index.js')).toEqual({ dir: 'node_modules/@cantoo/pdf-lib', name: '@cantoo/pdf-lib' });
    expect(packageOf('node_modules/a/node_modules/tslib/tslib.es6.js')).toEqual({ dir: 'node_modules/a/node_modules/tslib', name: 'tslib' });
    expect(packageOf('src/tools/merge-pdf/merge.ts')).toBeUndefined();
  });
  it('recognises Node built-in modules, and nothing else', () => {
    for (const m of ['fs', 'path', 'module', 'node:fs', 'fs/promises', 'worker_threads']) expect(NODE_BUILTINS.test(m), m).toBe(true);
    for (const m of ['fflate', 'pathe', 'fs-extra', './fs']) expect(NODE_BUILTINS.test(m), m).toBe(false);
  });
  it('a shipped .wasm import gives its file path in unit tests, and the bytes run', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(addWasm));
    expect((instance.exports.add as (a: number, b: number) => number)(2, 3)).toBe(5);
  });
});

describe('tool text similarity', () => {
  it('only counts text marked as tool-specific', () => {
    const html = '<section data-shared-text><p>shared words here</p></section><section data-tool-text><p>Merge PDF files in order</p></section><p>Privacy <span data-tool-text>own note</span></p>';
    expect(toolText(html)).toBe('Merge PDF files in order own note');
  });
  it('scores identical text as 1 and unrelated text as 0', () => {
    const a = new Set(['a b c d', 'b c d e']);
    expect(similarity(a, a)).toBe(1);
    expect(similarity(a, new Set(['x y z w']))).toBe(0);
    expect(similarity(a, new Set())).toBe(0);
  });
});

describe('kalpit.me/desk redirect page', () => {
  it('accepts a meta refresh or canonical link to desk.kalpit.me only', () => {
    expect(pointsToDesk('<meta http-equiv="refresh" content="0; url=https://desk.kalpit.me/">')).toBe(true);
    expect(pointsToDesk("<meta http-equiv='refresh' content='0;URL=https://desk.kalpit.me'>")).toBe(true);
    expect(pointsToDesk('<link rel="canonical" href="https://desk.kalpit.me/">')).toBe(false); // sends nobody anywhere
    expect(pointsToDesk(`<meta content="0; url='https://desk.kalpit.me/'" http-equiv="refresh">`)).toBe(true);
    expect(pointsToDesk('<meta http-equiv="refresh" content="0; url=https://desk.kalpit.me.evil.example/">')).toBe(false);
    expect(pointsToDesk('<a href="https://desk.kalpit.me/">Desk</a>')).toBe(false);
    expect(pointsToDesk('<p>Coming soon</p>')).toBe(false);
  });
});
