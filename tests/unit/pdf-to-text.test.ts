// PDF to text: real outcomes with pdf.js in Node. Hindi and the rupee sign come out as typed, lines and pages
// stay apart. Every test file is made up here (AGENTS.md rule 3).

import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { textOfPdf } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { ToolError } from '../../src/shell/errors.ts';

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const t of opened.splice(0)) await t.destroy();
});

describe('PDF to text', () => {
  it('every hostile file gets its exact plain error through pdf.js, never a crash or a result', async () => {
    for (const f of hostileFiles()) {
      const task = getDocument({ data: Uint8Array.from(f.bytes), verbosity: 0 });
      opened.push(task);
      const code = await textOfPdf(task, parsePages(''), true).then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
