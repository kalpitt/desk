// Page lists typed by people, such as "1, 3-5, 8" or "10-" (page 10 to the end). Shared by the PDF tools.
import { ToolError } from '../../shell/errors.ts';

export interface PageRange {
  /** First page, counted from 1. */
  from: number;
  /** Last page, counted from 1, or null for "to the end". */
  to: number | null;
}

/** Longest page list accepted, in characters. */
export const MAX_LIST = 500;

/** Reads a page list. An empty list means every page. Throws 'bad-pages' when it cannot be read. */
export function parsePages(list: string): PageRange[] {
  const text = list.slice(0, MAX_LIST).replace(/[\u2013\u2014]/g, '-').trim();
  if (text === '') return [{ from: 1, to: null }];
  const out: PageRange[] = [];
  for (const raw of text.split(/[,;]/)) {
    const part = raw.replace(/\s+/g, '');
    if (part === '') continue;
    const m = /^(\d{1,6})(?:(-)(\d{1,6})?)?$/.exec(part);
    if (!m) throw new ToolError('bad-pages');
    const from = Number(m[1]);
    const to = m[2] ? (m[3] ? Number(m[3]) : null) : from;
    if (from < 1 || (to !== null && to < from)) throw new ToolError('bad-pages');
    out.push({ from, to });
  }
  if (out.length === 0) throw new ToolError('bad-pages');
  return out;
}

/** Most pages a PDF tool works on, so a small hostile file that claims millions of pages cannot fill memory. */
export const MAX_PDF_PAGES = 10_000;

/** The pages a list picks in a file of `count` pages, as 0-based indexes in the order typed, once each. */
export function pickPages(ranges: readonly PageRange[], count: number, fileIndex: number): number[] {
  if (count > MAX_PDF_PAGES) throw new ToolError('too-complex', fileIndex);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const r of ranges) {
    const to = r.to ?? count;
    if (r.from > count || to > count) throw new ToolError('bad-pages', fileIndex);
    for (let p = r.from; p <= to; p++) {
      if (!seen.has(p)) {
        seen.add(p);
        out.push(p - 1);
      }
    }
  }
  return out;
}
