// PDF to text: real outcomes with pdf.js in Node. Hindi and the rupee sign come out as typed, lines and pages
// stay apart. Every test file is made up here (AGENTS.md rule 3).

import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { pageText, textOfPdf } from '../../src/tools/pdf-to-text/extract.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { ToolError } from '../../src/shell/errors.ts';

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const t of opened.splice(0)) await t.destroy();
});

describe('PDF to text', () => {
  it('keeps "25th" and "H2O" on their line, and reads sideways pages line by line', () => {
    // The pieces pdf.js gives for these lines, upright and on a page written up the paper.
    const upright = (size: number, x: number, y: number) => [size, 0, 0, size, x, y];
    const sideways = (size: number, x: number, y: number) => [0, size, -size, 0, 800 - y, x];
    // Turned half way round, where the angle of a piece can come out as plus or minus half a turn.
    const upsideDown = (size: number, x: number, y: number) => [-size, x % 2 < 1 ? 1e-9 : -1e-9, 0, -size, 600 - x, 800 - y];
    for (const at of [upright, sideways, upsideDown]) {
      expect(
        pageText([
          { str: 'Name', transform: at(12, 60, 700), width: 30 },
          { str: 'Amount', transform: at(12, 200, 700), width: 41, hasEOL: true },
          { str: 'Due on the 25', transform: at(12, 60, 650), width: 75.4 },
          { str: 'th', transform: at(7, 135.4, 655), width: 5.8 },
          { str: ' ', transform: at(7, 141.2, 655), width: 3.4 },
          { str: 'of March, H', transform: at(12, 144.6, 650), width: 62 },
          { str: '2', transform: at(7, 206.6, 647), width: 3.9 },
          { str: 'O', transform: at(12, 210.5, 650), width: 9 },
          { str: 'small row', transform: at(6, 60, 643), width: 40 },
          { str: 'next row', transform: at(6, 60, 636), width: 40 },
        ]),
        at.name,
      ).toBe('Name Amount\nDue on the 25th of March, H2O\nsmall row\nnext row');
    }
  });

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
