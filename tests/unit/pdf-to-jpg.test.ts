// PDF to JPG: opening hostile files, page sizes and page choice. Drawing itself needs a browser and is tested in
// tests/e2e/pdf-to-jpg.spec.ts (Hindi and ₹ pages, damaged files). Every test file is made up here (rule 3).
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { openTask } from '../../src/tools/pdf-to-jpg/open.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';

describe('PDF to JPG', () => {
  it('every hostile file gets its exact plain error through pdf.js, never a crash or a result', async () => {
    for (const f of hostileFiles()) {
      const code = await openTask(getDocument({ data: Uint8Array.from(f.bytes), verbosity: 0 })).then(
        async ({ doc, destroy }) => {
          // Whatever opens must also give its pages, so a page count of 0 or a broken page tree is not a result.
          expect(doc.numPages, f.name).toBeGreaterThan(0);
          await destroy();
          return 'ok';
        },
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
