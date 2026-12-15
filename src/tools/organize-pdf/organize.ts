// Organize PDF pages: the kept pages, in their new order, copied into a new PDF with Merge PDF's copier. Links and
// bookmarks follow their pages; ones that pointed at a deleted page are dropped. Deleted pages are not in the new file
// at all, because only the kept pages (and what they use) are copied.
import { ToolError } from '../../shell/errors.ts';
import { parseOrder } from '../../shell/pagegrid.ts';
import { mergePdfs, openPdf, type MergeInput } from '../merge-pdf/merge.ts';

export interface Organized {
  bytes: Uint8Array;
  /** Pages in the new file, and pages left out. */
  kept: number;
  deleted: number;
  /** Nothing was moved or deleted, so the original came back. */
  unchanged: boolean;
}

/** Checks the file and counts its pages, without keeping the parsed file while Merge PDF's copier parses it again. */
async function pageCount(file: MergeInput): Promise<number> {
  return (await openPdf(file, 0)).getPageCount();
}

export async function organizePdf(file: MergeInput, value: string, onProgress?: (v: number) => void): Promise<Organized> {
  const count = await pageCount(file);
  if (value === '') return { bytes: new Uint8Array(file.bytes), kept: count, deleted: 0, unchanged: true };
  const order = parseOrder(value, count);
  if (!order) throw new ToolError('bad-pages', 0);
  const bytes = await mergePdfs([{ name: file.name, bytes: file.bytes, pages: order }], {
    fileBookmarks: false,
    creator: 'Desk Organize PDF pages',
    ...(onProgress ? { onProgress: (v: number) => onProgress(v) } : {}),
  });
  return { bytes, kept: order.length, deleted: count - order.length, unchanged: false };
}
