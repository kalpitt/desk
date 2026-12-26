// Thumbnail of a PDF's first page and its page count, drawn with pdf.js inside the tool's worker.
// pdf.js runs without its own worker (its worker code is bundled here), without eval, without font
// loading (glyphs are drawn as paths). It fetches only its own two picture decoders, from this site.
// The "legacy" build is the same reader, made to run in browsers more than a few months old. The normal build needs
// Chrome 145 or Safari 26.2, and on an older phone it stops without a word before the first page.
import './older-browsers.ts';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { WorkerMessageHandler } from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import jbig2Wasm from 'pdfjs-dist/wasm/jbig2.wasm';
import openjpegWasm from 'pdfjs-dist/wasm/openjpeg.wasm';
import { ToolError } from '../../shell/errors.ts';
import type { InputFile, PreviewResult } from '../../shell/types.ts';
import type { PageThumb } from '../../shell/worker-host.ts';

// pdf.js looks for this to run its parser in the same thread instead of starting another worker.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = { WorkerMessageHandler };

/** Longest side of a thumbnail, in pixels. Small, so a hostile page size cannot use up memory. */
export const THUMB_PX = 160;
/** Longest side of a large preview (the page an area is picked on). Kept well under ToolShell's size limit. */
export const BIG_PX = 1600;

/** Canvases for pdf.js in a worker, where there is no document to make <canvas> elements. */
class OffscreenCanvasFactory {
  create(width: number, height: number) {
    if (!(width > 0 && height > 0)) throw new Error('Invalid canvas size');
    const canvas = new OffscreenCanvas(width, height);
    return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
  }
  reset(c: { canvas: OffscreenCanvas | null }, width: number, height: number) {
    if (!c.canvas || !(width > 0 && height > 0)) throw new Error('Invalid canvas');
    c.canvas.width = width;
    c.canvas.height = height;
  }
  destroy(c: { canvas: OffscreenCanvas | null; context: unknown }) {
    if (c.canvas) c.canvas.width = c.canvas.height = 0;
    c.canvas = null;
    c.context = null;
  }
  getNoAlphaContext(canvas: OffscreenCanvas) {
    return canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  }
}

/** SVG filters need a document; thumbnails do without them. */
class NoFilterFactory {
  addFilter() {
    return 'none';
  }
  addHCMFilter() {
    return 'none';
  }
  addAlphaFilter() {
    return 'none';
  }
  addLuminosityFilter() {
    return 'none';
  }
  addKnockoutFilter() {
    return 'none';
  }
  addHighlightHCMFilter() {
    return 'none';
  }
  addSelectionHCMFilter() {
    return 'none';
  }
  addSelectionFilter() {
    return 'none';
  }
  createSelectionStyle() {
    return null;
  }
  destroy() {}
}

// Scanners save black-and-white pages as fax (CCITT) or JBIG2 pictures and colour ones often as JPEG 2000. pdf.js reads
// these only with its WASM decoders; without them the page comes out blank, with no error.
const DECODERS: Record<string, string> = { 'jbig2.wasm': jbig2Wasm, 'openjpeg.wasm': openjpegWasm };

let decoderMissing = false;

/** Throws when a page needed a decoder that did not load, for example offline: pdf.js leaves the picture out and carries on. */
export function checkDecoders(): void {
  if (decoderMissing) throw new ToolError('failed');
}

/** Gives pdf.js its decoders from this site. It asks for character maps and fonts here too, which Desk does not ship. */
class OwnDecoders {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const url = kind === 'wasmUrl' ? DECODERS[filename] : undefined;
    if (!url) throw new Error(`Not shipped: ${filename}`);
    try {
      const res = await fetch(new URL(url, self.location.href));
      if (!res.ok) throw new Error(`Decoder not loaded: ${filename}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      decoderMissing = true;
      throw err;
    }
  }
}

/** Opens a PDF with pdf.js inside this worker, under the strict CSP. Shared by the PDF tools that draw pages. */
export function openPdfJs(bytes: ArrayBuffer | Uint8Array, maxImageSize = 16_000_000) {
  return getDocument({
    data: new Uint8Array(bytes),
    // Bigger images are skipped, so a hostile image cannot use up memory.
    maxImageSize,
    canvasMaxAreaInBytes: 64_000_000,
    // Fonts load through the worker's own FontFaceSet where the browser has one; without it, glyphs are drawn as paths.
    ownerDocument: globalThis as unknown as Document,
    disableFontFace: !('fonts' in globalThis),
    useSystemFonts: 'fonts' in globalThis,
    useWorkerFetch: false,
    useWasm: true,
    BinaryDataFactory: OwnDecoders,
    // OwnDecoders knows the addresses. When a decoder does not load, pdf.js looks for a script here that Desk does not
    // ship: an address that cannot exist makes that fail at once, without a request.
    wasmUrl: 'http://[/',
    enableXfa: false,
    stopAtErrors: false,
    isOffscreenCanvasSupported: true,
    disableWorkerRendering: true,
    verbosity: 0,
    CanvasFactory: OffscreenCanvasFactory,
    FilterFactory: NoFilterFactory,
  });
}

export async function previewPdf(file: InputFile, size?: number, pageNumber = 1): Promise<PreviewResult> {
  const px = size === undefined ? THUMB_PX : Math.min(BIG_PX, Math.max(THUMB_PX, Math.round(size)));
  // Images over 16 megapixels are skipped in previews.
  const task = openPdfJs(file.bytes);
  try {
    const doc: PDFDocumentProxy = await task.promise;
    const pages = doc.numPages;
    // A page the file does not have: no picture, but the page count, so the shell can say so.
    if (pageNumber > pages) return { pages };
    const page = await doc.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const longest = Math.max(base.width, base.height);
    if (!(longest > 0)) return { pages };
    const viewport = page.getViewport({ scale: px / longest });
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
    try {
      const context = canvas.getContext('2d');
      if (!context) return { pages };
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context as unknown as CanvasRenderingContext2D, canvas: null, viewport, annotationMode: 0 } as unknown as Parameters<typeof page.render>[0]).promise;
      // No picture is better than a blank page.
      if (decoderMissing) return { pages };
      // A large preview is a JPEG: a page full of photos as a PNG this size could be several megabytes.
      const type = size === undefined ? 'image/png' : 'image/jpeg';
      const blob = await canvas.convertToBlob(type === 'image/jpeg' ? { type, quality: 0.85 } : { type });
      return { pages, image: { bytes: await blob.arrayBuffer(), type } };
    } finally {
      // Free the page's pixels and pdf.js's copy of the page, also when drawing fails.
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

/** Most pages drawn for a page grid. A longer file still opens; its later pages show as numbered boxes. */
export const MAX_THUMBS = 2000;

/** Draws every page at thumbnail size, in order, for a page grid (Organize pages). */
export async function thumbsPdf(file: InputFile, emit: (t: PageThumb) => void): Promise<void> {
  const task = openPdfJs(file.bytes);
  try {
    const doc: PDFDocumentProxy = await task.promise;
    const pages = doc.numPages;
    for (let n = 1; n <= pages; n++) {
      if (n > MAX_THUMBS) {
        emit({ page: n, pages });
        continue;
      }
      try {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const longest = Math.max(base.width, base.height);
        if (!(longest > 0)) throw new Error('empty page');
        const viewport = page.getViewport({ scale: THUMB_PX / longest });
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
        let bytes: ArrayBuffer;
        try {
          const context = canvas.getContext('2d');
          if (!context) throw new Error('no canvas');
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: context as unknown as CanvasRenderingContext2D, canvas: null, viewport, annotationMode: 0 } as unknown as Parameters<typeof page.render>[0]).promise;
          checkDecoders();
          bytes = await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer();
        } finally {
          // Up to 2,000 pages in a row: each page's pixels are freed before the next, also when one fails.
          canvas.width = canvas.height = 0;
          page.cleanup();
        }
        emit({ page: n, pages, image: { bytes, type: 'image/png' } });
      } catch {
        // One page that cannot be drawn shows as a numbered box; the others still come.
        emit({ page: n, pages });
      }
    }
  } finally {
    await task.destroy();
  }
}
