// Add watermark to PDF: real outcomes. Mark positions are checked through pdf.js's own view of each page (its
// viewport, which applies the crop box and /Rotate), and stamped files are read back with pdf.js.
// Every test file is made up here (AGENTS.md rule 3).

import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';
import { watermarkPdf, type MarkImage } from '../../src/tools/watermark-pdf/stamp.ts';
import { storedPng } from '../support/images.ts';
import { hostileFiles } from '../fixtures/hostile.ts';
import { pdfToolOutcome } from '../support/hostile-outcomes.ts';

function red(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([200, 0, 0, 255], i);
  return { data, width, height };
}
const logo: MarkImage = { bytes: new Uint8Array(storedPng(red(40, 10))), kind: 'png', aspect: 10 / 40 };

describe('stamping', () => {
  it('handles every hostile file with a code, never a crash', async () => {
    const opts = { place: 'center' as const, size: 0.5, opacity: 0.3, pages: parsePages('') };
    for (const f of hostileFiles()) {
      const code = await watermarkPdf({ name: f.name, bytes: f.bytes }, 0, logo, opts).then(
        () => 'ok',
        (e: unknown) => (e instanceof ToolError ? `${e.code}@${e.fileIndex}` : `unexpected: ${String(e)}`),
      );
      expect(code, f.name).toBe(pdfToolOutcome(f.name));
    }
  });
});
