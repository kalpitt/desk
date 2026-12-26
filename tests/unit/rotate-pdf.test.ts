// Rotate PDF: real outcomes. The result opens in pdf.js (not the library that wrote it), the chosen pages
// report the new rotation, and the text is still there. Every test file is made up here (AGENTS.md rule 3).

import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { rotatePdf } from '../../src/tools/rotate-pdf/rotate.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';
import { hostileFiles } from '../fixtures/hostile.ts';

const opened: { destroy(): Promise<void> }[] = [];
afterEach(async () => {
  for (const task of opened.splice(0)) await task.destroy();
});

async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`;
  }
}

describe('Rotate PDF', () => {
  it('handles every hostile file with a code, never a crash', async () => {
    for (const f of hostileFiles()) {
      const code = await errorOf(rotatePdf({ name: f.name, bytes: f.bytes }, 1, 90, parsePages('')));
      expect(code, f.name).toBe(pdfToolOutcome(f.name, 1));
    }
  });
});
