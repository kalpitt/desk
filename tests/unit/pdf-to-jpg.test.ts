// PDF to JPG: page sizes and page choice. Drawing itself needs a browser and is tested in tests/e2e/pdf-to-jpg.spec.ts.
import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/shell/errors.ts';
import { addOutput, checkPage, MAX_OUTPUT_BYTES, MAX_PAGES, pagePixels, pagesToDraw } from '../../src/tools/pdf-to-jpg/plan.ts';
import { parsePages } from '../../src/tools/rotate-pdf/pages.ts';

describe('PDF to JPG', () => {
  it('works out pixels from points and dots per inch', () => {
    expect(pagePixels(595.28, 841.89, 150)).toMatchObject({ width: 1240, height: 1754 });
    expect(pagePixels(612, 792, 72)).toMatchObject({ width: 612, height: 792, scale: 1 });
    expect(pagePixels(300, 400, 300)).toMatchObject({ width: 1250, height: 1667 });
  });

  it('refuses a page too big to draw safely, and broken sizes', () => {
    expect(() => checkPage(14_400, 14_400, 600)).toThrow(expect.objectContaining({ code: 'too-complex' }));
    expect(() => checkPage(0, 100, 150)).toThrow(ToolError);
    expect(() => checkPage(Number.NaN, 100, 150)).toThrow(ToolError);
    expect(checkPage(595.28, 841.89, 600).width).toBe(4961);
  });

  it('stops once all the pictures together pass the memory limit', () => {
    let held = 0;
    held = addOutput(held, MAX_OUTPUT_BYTES - 10);
    expect(addOutput(held, 10)).toBe(MAX_OUTPUT_BYTES);
    expect(() => addOutput(held, 11)).toThrow(expect.objectContaining({ code: 'too-complex' }));
  });

  it('draws all pages by default, or the pages listed, in order', () => {
    expect(pagesToDraw(parsePages(''), 3)).toEqual([0, 1, 2]);
    expect(pagesToDraw(parsePages('3, 1'), 3)).toEqual([2, 0]);
    expect(() => pagesToDraw(parsePages('4'), 3)).toThrow(expect.objectContaining({ code: 'bad-pages' }));
    expect(() => pagesToDraw(parsePages(''), MAX_PAGES + 1)).toThrow(expect.objectContaining({ code: 'too-complex' }));
  });
});
