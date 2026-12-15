// Add watermark to PDF: one image (the text drawn by the browser, or the logo) embedded once and drawn on every
// chosen page, see-through, so it sits over the page without changing anything under it.
import { degrees, type PDFImage } from '@cantoo/pdf-lib';
import { seenRect } from '../crop-pdf/crop.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { pickPages, type PageRange } from '../rotate-pdf/pages.ts';
import type { Place } from '../watermark-image/layout.ts';
import { marksOnPage } from './place.ts';

export interface MarkImage {
  bytes: Uint8Array;
  kind: 'png' | 'jpeg';
  /** Height divided by width. */
  aspect: number;
}

export interface StampOptions {
  place: Place;
  /** 0 to 1 of the shown page's width. */
  size: number;
  /** 0 to 1. */
  opacity: number;
  /** Empty for every page. */
  pages: readonly PageRange[];
}

function rotationOf(angle: number): number {
  return (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
}

export async function watermarkPdf(
  file: MergeInput,
  fileIndex: number,
  mark: MarkImage,
  opts: StampOptions,
  onPage?: (done: number, total: number) => void,
): Promise<{ bytes: Uint8Array; marked: number }> {
  const doc = await openPdf(file, fileIndex);
  const pages = doc.getPages();
  const picked = pickPages(opts.pages, pages.length, fileIndex);
  const image: PDFImage = mark.kind === 'png' ? await doc.embedPng(mark.bytes) : await doc.embedJpg(mark.bytes);
  picked.forEach((i, k) => {
    const page = pages[i]!;
    for (const d of marksOnPage(seenRect(page), rotationOf(page.getRotation().angle), opts.size, mark.aspect, opts.place)) {
      page.drawImage(image, { x: d.x, y: d.y, width: d.width, height: d.height, rotate: degrees(d.rotate), opacity: opts.opacity });
    }
    onPage?.(k + 1, picked.length);
  });
  return { bytes: await doc.save({ useObjectStreams: true }), marked: picked.length };
}
