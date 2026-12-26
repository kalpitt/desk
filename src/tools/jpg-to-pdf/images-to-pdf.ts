// JPG to PDF: one picture per page, with pdf-lib. A JPG that is already upright goes into the PDF without its hidden
// data (a phone writes the place a photo was taken) but with its picture data untouched, so it keeps its exact quality. Other pictures (WebP, turned phone photos, animations) are decoded first.
import { PDFDocument, type PDFImage } from '@cantoo/pdf-lib';
import { ToolError } from '../../shell/errors.ts';
import type { Codecs } from '../compress-image/codecs.ts';
import { readHeader } from '../../shell/image-header.ts';
import { hasTransparency, LIMITS, type Decoder } from '../compress-image/pixels.ts';
import { jpegOrientation } from '../../shell/jpeg-orientation.ts';
import { stripMetadata } from '../remove-photo-metadata/strip.ts';

export type PageSize = 'a4' | 'letter' | 'fit';
export type Orientation = 'auto' | 'portrait' | 'landscape';

export interface PdfOptions {
  pageSize: PageSize;
  orientation: Orientation;
  /** Space around each picture, in millimetres. */
  marginMm: number;
}

/** Page sizes in points (1/72 inch), portrait. */
const SIZES: Record<Exclude<PageSize, 'fit'>, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
const MM = 72 / 25.4;
/** JPG quality for pictures that must be decoded and saved again. High, so the PDF looks like the original. */
const REENCODE_QUALITY = 92;

export interface Placement {
  page: [number, number];
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Page size and where the picture goes: centred, as large as fits inside the margins, shape kept. */
export function place(imgW: number, imgH: number, o: PdfOptions): Placement {
  const wide = imgW > imgH;
  const landscape = o.orientation === 'landscape' || (o.orientation === 'auto' && wide);
  let page: [number, number];
  const margin = Math.max(0, o.marginMm) * MM;
  if (o.pageSize === 'fit') {
    // The picture's own shape, with its longer side as long as an A4 page, plus the margins.
    const long = SIZES.a4[1];
    const s = long / Math.max(imgW, imgH);
    page = [imgW * s + 2 * margin, imgH * s + 2 * margin];
  } else {
    const [w, h] = SIZES[o.pageSize];
    page = landscape ? [h, w] : [w, h];
  }
  const boxW = Math.max(1, page[0] - 2 * margin);
  const boxH = Math.max(1, page[1] - 2 * margin);
  const s = Math.min(boxW / imgW, boxH / imgH);
  const width = imgW * s;
  const height = imgH * s;
  return { page, x: (page[0] - width) / 2, y: (page[1] - height) / 2, width, height };
}

async function embed(
  doc: PDFDocument,
  file: { bytes: ArrayBuffer },
  fileIndex: number,
  deps: { codecs: Codecs; decoder: Decoder },
): Promise<{ image: PDFImage; firstFrameOnly: boolean }> {
  const header = readHeader(file.bytes, fileIndex);
  if (header.width * header.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  if (header.kind === 'jpeg' && jpegOrientation(file.bytes) === 1) {
    try {
      return { image: await doc.embedJpg(stripMetadata(file.bytes, fileIndex).bytes), firstFrameOnly: false };
    } catch {
      // Its hidden data could not be taken out, or pdf-lib could not read it: decode it like any other picture.
    }
  }
  if (header.kind === 'png' && !header.animated) {
    try {
      return { image: await doc.embedPng(new Uint8Array(file.bytes)), firstFrameOnly: false };
    } catch {
      // An unusual PNG: decode it, then store the pixels as a plain PNG.
    }
  }
  const px = await deps.decoder.decode(file.bytes, header, fileIndex);
  if (px.width * px.height > LIMITS.maxPixels) throw new ToolError('too-complex', fileIndex);
  const image = hasTransparency(px)
    ? await doc.embedPng(await deps.codecs.optimisePng(px))
    : await doc.embedJpg(await deps.codecs.encodeJpeg(px, REENCODE_QUALITY));
  return { image, firstFrameOnly: header.animated };
}

export async function imagesToPdf(
  files: readonly { name: string; bytes: ArrayBuffer }[],
  opts: PdfOptions,
  deps: { codecs: Codecs; decoder: Decoder },
  onFile: (index: number, done: boolean) => void = () => {},
): Promise<{ bytes: Uint8Array; firstFrameOnly: boolean }> {
  const doc = await PDFDocument.create();
  let firstFrameOnly = false;
  for (const [i, f] of files.entries()) {
    onFile(i, false);
    const r = await embed(doc, f, i, deps);
    firstFrameOnly ||= r.firstFrameOnly;
    const p = place(r.image.width, r.image.height, opts);
    doc.addPage(p.page).drawImage(r.image, { x: p.x, y: p.y, width: p.width, height: p.height });
    onFile(i, true);
  }
  return { bytes: await doc.save({ useObjectStreams: true }), firstFrameOnly };
}
