// Crop PDF: sets the crop box of each chosen page, the part of the page that viewers show and printers print.
// The area is picked on a picture of page 1 and kept as fractions of the page as it is seen (turned the way the page's
// /Rotate value turns it), so the same share of every chosen page is kept, whatever its size.
// The page contents are not touched: text stays selectable, and the hidden part is still in the file.
import { ToolError } from '../../shell/errors.ts';
import { regionFractions, type Rect } from '../../shell/region.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';
import { pickPages, type PageRange } from '../rotate-pdf/pages.ts';

/** A box in PDF points: left, bottom, right, top. */
export interface PdfBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** pdf-lib's {x, y, width, height} as a box; a box stored with its corners swapped (negative width) is turned round. */
export function toBox(r: { x: number; y: number; width: number; height: number }): PdfBox {
  return { x0: Math.min(r.x, r.x + r.width), y0: Math.min(r.y, r.y + r.height), x1: Math.max(r.x, r.x + r.width), y1: Math.max(r.y, r.y + r.height) };
}

/** The part of a page that is seen: its crop box inside its media box (the way pdf.js and viewers draw it). */
export function visibleBox(media: PdfBox, crop: PdfBox): PdfBox {
  const box = { x0: Math.max(media.x0, crop.x0), y0: Math.max(media.y0, crop.y0), x1: Math.min(media.x1, crop.x1), y1: Math.min(media.y1, crop.y1) };
  // A crop box outside the media box is ignored by viewers: the whole media box is shown.
  return box.x1 > box.x0 && box.y1 > box.y0 ? box : media;
}

/**
 * The seen part of a page as x, y, width and height, for tools that place marks on it. Crop boxes may be written
 * backwards (negative width) or reach outside the media box; viewers show the overlap, and so does this.
 */
export function seenRect(page: { getMediaBox(): PageRect; getCropBox(): PageRect }): PageRect {
  const b = visibleBox(toBox(page.getMediaBox()), toBox(page.getCropBox()));
  return { x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0 };
}

type PageRect = { x: number; y: number; width: number; height: number };

/** One point (u, v) of the page as seen, in fractions from its top left, to PDF points (the page turned by `rotate`). */
export function seenPoint(u: number, v: number, box: PdfBox, rotate: number): [number, number] {
  const W = box.x1 - box.x0;
  const H = box.y1 - box.y0;
  switch (rotate) {
    case 90:
      return [box.x0 + v * W, box.y0 + u * H];
    case 180:
      return [box.x1 - u * W, box.y0 + v * H];
    case 270:
      return [box.x1 - v * W, box.y1 - u * H];
    default:
      return [box.x0 + u * W, box.y1 - v * H];
  }
}

/**
 * The PDF box for an area given as fractions of the page as seen on screen (from the top left), for a page whose
 * seen part is `box` and which is turned clockwise by `rotate` degrees (0, 90, 180 or 270).
 */
export function areaToBox(f: Rect, box: PdfBox, rotate: number): PdfBox {
  const [ax, ay] = seenPoint(f.x, f.y, box, rotate);
  const [bx, by] = seenPoint(f.x + f.w, f.y + f.h, box, rotate);
  return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
}

export interface CropResult {
  bytes: Uint8Array;
  /** Pages whose crop box was set. 0 when the area was the whole page, and the original came back. */
  cropped: number;
}

export async function cropPdf(file: MergeInput, fileIndex: number, region: string, pages: readonly PageRange[]): Promise<CropResult> {
  const doc = await openPdf(file, fileIndex);
  const all = doc.getPages();
  const picked = pickPages(pages, all.length, fileIndex);
  const area = regionFractions(region);
  if (!area) return { bytes: new Uint8Array(file.bytes), cropped: 0 };
  for (const i of picked) {
    const page = all[i]!;
    const seen = visibleBox(toBox(page.getMediaBox()), toBox(page.getCropBox()));
    const rotate = (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;
    const b = areaToBox(area, seen, rotate);
    if (!(b.x1 - b.x0 > 0 && b.y1 - b.y0 > 0)) throw new ToolError('damaged', fileIndex);
    page.setCropBox(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  }
  return { bytes: await doc.save({ useObjectStreams: true }), cropped: picked.length };
}
