// Split PDF: copy chosen pages into new files with pdf-lib. Pages are copied whole, so text stays selectable.
import { PDFDocument } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { pickPages, type PageRange } from '../rotate-pdf/pages.ts';

export type SplitPlan = { mode: 'ranges'; ranges: readonly PageRange[] } | { mode: 'every'; size: number } | { mode: 'pick'; ranges: readonly PageRange[] };

export interface Part {
  /** 0-based page indexes, in order. */
  pages: number[];
  /** For the download name, such as "pages-1-3" or "page-4". */
  label: string;
}

/** Most files one split may make: each is a separate download. */
export const MAX_PARTS = 500;

function label(pages: readonly number[]): string {
  const first = (pages[0] ?? 0) + 1;
  const last = (pages[pages.length - 1] ?? 0) + 1;
  const contiguous = pages.every((p, i) => i === 0 || p === (pages[i - 1] as number) + 1);
  if (pages.length === 1) return `page-${first}`;
  return contiguous ? `pages-${first}-${last}` : `pages-${pages.map((p) => p + 1).join('-')}`;
}

/** Which pages go into which new file, for a file of `count` pages. */
export function partsFor(plan: SplitPlan, count: number, fileIndex: number): Part[] {
  let groups: number[][];
  if (plan.mode === 'every') {
    const size = Math.max(1, Math.floor(plan.size));
    groups = [];
    for (let start = 0; start < count; start += size) groups.push(Array.from({ length: Math.min(size, count - start) }, (_, k) => start + k));
  } else if (plan.mode === 'pick') {
    groups = [pickPages(plan.ranges, count, fileIndex)];
  } else {
    groups = plan.ranges.map((r) => pickPages([r], count, fileIndex));
  }
  if (groups.length > MAX_PARTS) throw new ToolError('too-complex', fileIndex);
  return groups.map((pages) => ({ pages, label: label(pages) }));
}

export async function splitPdf(
  file: MergeInput,
  fileIndex: number,
  plan: SplitPlan,
  onPart: (done: number, total: number) => void = () => {},
): Promise<{ bytes: Uint8Array; label: string }[]> {
  const doc = await openPdf(file, fileIndex);
  const parts = partsFor(plan, doc.getPageCount(), fileIndex);
  const out: { bytes: Uint8Array; label: string }[] = [];
  for (const [n, part] of parts.entries()) {
    const piece = await PDFDocument.create({ updateMetadata: false });
    let copied;
    try {
      copied = await piece.copyPages(doc, part.pages);
    } catch {
      throw new ToolError('damaged', fileIndex);
    }
    for (const page of copied) piece.addPage(page);
    const title = doc.getTitle();
    if (title) piece.setTitle(title);
    out.push({ bytes: await piece.save({ useObjectStreams: true }), label: part.label });
    onPart(n + 1, parts.length);
  }
  return out;
}
