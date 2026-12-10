// PDF to JPG: which pages to draw and at how many pixels. Kept apart from pdf.js so unit tests can run it in Node.
import { ToolError } from '../../shell/errors.ts';
import { pickPages, type PageRange } from '../rotate-pdf/pages.ts';

/** Largest picture per page, in pixels: an A4 page at 600 dots per inch is about 35 million. */
export const MAX_PAGE_PIXELS = 40_000_000;
/** Most pages drawn in one go: each one is a separate download. */
export const MAX_PAGES = 500;
/** Most bytes held for all pictures together, so many pages at a high resolution cannot use up the tab's memory. */
export const MAX_OUTPUT_BYTES = 600_000_000;

/** Adds one picture's size to the running total, and stops the job once the total passes the limit. */
export function addOutput(held: number, bytes: number, limit = MAX_OUTPUT_BYTES): number {
  const total = held + bytes;
  if (total > limit) throw new ToolError('too-complex', 0);
  return total;
}

/** Pixels for a page of `width` × `height` points (1/72 inch) at `dpi` dots per inch. */
export function pagePixels(width: number, height: number, dpi: number): { width: number; height: number; scale: number } {
  const scale = dpi / 72;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

/** Checks a page's size before drawing it, so a hostile page size cannot use up memory. */
export function checkPage(width: number, height: number, dpi: number): { width: number; height: number; scale: number } {
  const px = pagePixels(width, height, dpi);
  if (!(width > 0 && height > 0) || px.width * px.height > MAX_PAGE_PIXELS) throw new ToolError('too-complex', 0);
  return px;
}

/** The 0-based pages to draw, in order. */
export function pagesToDraw(ranges: readonly PageRange[], count: number): number[] {
  const pages = pickPages(ranges, count, 0);
  if (pages.length > MAX_PAGES) throw new ToolError('too-complex', 0);
  return pages;
}
