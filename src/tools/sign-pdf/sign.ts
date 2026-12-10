// Sign PDF: puts a picture of a signature on one page, inside the box picked on that page, as large as fits without
// stretching. On a turned page (/Rotate) the picture is turned with it, so it reads upright where the box was drawn.
// The page's own contents are not changed. This is a picture of a signature, not a certified digital signature.
import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import { regionFractions, type Rect } from '../../shell/region.ts';
import type { OptionImage } from '../../shell/types.ts';
import { areaToBox, toBox, visibleBox, type PdfBox } from '../crop-pdf/crop.ts';
import { openPdf, type MergeInput } from '../merge-pdf/merge.ts';

/** Largest signature picture accepted from the page (the shell sends at most 1,600 pixels a side). */
export const MAX_SIGNATURE_SIDE = 4000;

/** PNG width and height from its header, or null when it is not a PNG. */
export function pngSize(b: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || sig.some((v, i) => b[i] !== v)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { width: dv.getUint32(16), height: dv.getUint32(20) };
}

/**
 * The part of the box (fractions of the page as seen) that a picture of the given proportions fills when it is as
 * large as fits and centred. `seenW` and `seenH` are the page's size as seen on screen.
 */
export function fitInside(box: Rect, ratio: number, seenW: number, seenH: number): Rect {
  const bw = box.w * seenW;
  const bh = box.h * seenH;
  let w = bw;
  let h = w / ratio;
  if (h > bh) {
    h = bh;
    w = h * ratio;
  }
  return { x: box.x + (bw - w) / 2 / seenW, y: box.y + (bh - h) / 2 / seenH, w: w / seenW, h: h / seenH };
}

/**
 * Where pdf-lib must draw a picture so that, on a page turned by `rotate`, it shows upright and fills `b`.
 * pdf-lib turns a picture anticlockwise about its bottom-left corner, which is why the corner moves.
 */
export function placement(b: PdfBox, rotate: number): { x: number; y: number; width: number; height: number; rotate: number } {
  const bw = b.x1 - b.x0;
  const bh = b.y1 - b.y0;
  switch (rotate) {
    case 90:
      return { x: b.x1, y: b.y0, width: bh, height: bw, rotate: 90 };
    case 180:
      return { x: b.x1, y: b.y1, width: bw, height: bh, rotate: 180 };
    case 270:
      return { x: b.x0, y: b.y1, width: bh, height: bw, rotate: 270 };
    default:
      return { x: b.x0, y: b.y0, width: bw, height: bh, rotate: 0 };
  }
}

export async function signPdf(file: MergeInput, signature: OptionImage, pageNumber: number, region: string): Promise<Uint8Array> {
  if (!signature || signature.bytes.byteLength === 0) throw new ToolError('no-signature');
  const png = new Uint8Array(signature.bytes);
  const size = pngSize(png);
  if (!size || size.width < 1 || size.height < 1 || size.width > MAX_SIGNATURE_SIDE || size.height > MAX_SIGNATURE_SIDE) throw new ToolError('no-signature');
  const doc: PDFDocument = await openPdf(file, 0);
  const pages = doc.getPages();
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pages.length) throw new ToolError('bad-pages', 0);
  const page = pages[pageNumber - 1]!;
  const seen = visibleBox(toBox(page.getMediaBox()), toBox(page.getCropBox()));
  const rotate = (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;
  const turned = rotate === 90 || rotate === 270;
  const seenW = turned ? seen.y1 - seen.y0 : seen.x1 - seen.x0;
  const seenH = turned ? seen.x1 - seen.x0 : seen.y1 - seen.y0;
  const area = regionFractions(region) ?? { x: 0, y: 0, w: 1, h: 1 };
  const fitted = fitInside(area, size.width / size.height, seenW, seenH);
  const where = placement(areaToBox(fitted, seen, rotate), rotate);
  let image;
  try {
    image = await doc.embedPng(png);
  } catch {
    throw new ToolError('no-signature');
  }
  page.drawImage(image, { x: where.x, y: where.y, width: where.width, height: where.height, rotate: degrees(where.rotate) });
  return doc.save({ useObjectStreams: true });
}
