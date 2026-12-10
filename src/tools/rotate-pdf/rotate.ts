// Rotate PDF: sets each chosen page's /Rotate value, so the turn is saved in the file and every viewer shows it.
// The page contents are not touched: text stays selectable and nothing is re-compressed.
import { degrees } from '@cantoo/pdf-lib';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { pickPages, type PageRange } from './pages.ts';

export async function rotatePdf(file: MergeInput, fileIndex: number, turn: 90 | 180 | 270, pages: readonly PageRange[]): Promise<{ bytes: Uint8Array; rotated: number }> {
  const doc = await openPdf(file, fileIndex);
  const all = doc.getPages();
  const picked = pickPages(pages, all.length, fileIndex);
  for (const i of picked) {
    const page = all[i]!;
    // Some files store odd values such as -90 or 450: normalise to 0, 90, 180 or 270.
    const now = (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;
    page.setRotation(degrees((now + turn) % 360));
  }
  return { bytes: await doc.save({ useObjectStreams: true }), rotated: picked.length };
}
