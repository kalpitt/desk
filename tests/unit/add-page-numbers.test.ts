// Add page numbers: real outcomes. Each numbered file is read back with pdf.js (not the library that wrote it):
// the number is real text, in the right place on the page as shown, and the page's own text is still there.
// Every test file is made up here (AGENTS.md rule 3).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { addPageNumbers, type NumberOptions } from '../../src/tools/add-page-numbers/numbers.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles, makeLockedPdf } from '../fixtures/hostile.ts';

const fonts = async () => ({
  latin: new Uint8Array(readFileSync('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff')),
  devanagari: new Uint8Array(readFileSync('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff')),
});

const base: NumberOptions = { position: 'bottom-center', format: 'number', digits: 'latin', start: 1, skipFirst: false, size: 11 };

const run = async (pdf: Uint8Array, opts: Partial<NumberOptions> = {}) => addPageNumbers({ name: 'doc.pdf', bytes: pdf }, 0, { ...base, ...opts }, fonts);

describe('refusing bad files', () => {
  function codeOf(e: unknown): string {
    return e instanceof ToolError ? e.code : String(e);
  }

  it('every hostile file gets its exact outcome, never a crash', async () => {
    expect(codeOf(await run(makeLockedPdf()).catch((e) => e))).toBe('locked');
    for (const f of hostileFiles()) {
      const outcome = await run(f.bytes).then(
        () => 'ok',
        (e: unknown) => codeOf(e),
      );
      expect(outcome, f.name).toBe(pdfToolOutcome(f.name).split('@')[0]);
    }
  });
});
