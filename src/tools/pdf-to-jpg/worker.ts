// Draws each chosen page with pdf.js in this worker, then saves it as JPG (MozJPEG) or PNG.
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ToolError } from '../../shell/errors.ts';
import type { OutputFile } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { codecs } from '../compress-image/browser.ts';
import { openPdfJs, previewPdf } from '../merge-pdf/preview.ts';
import { parsePages } from '../rotate-pdf/pages.ts';
import { asBlob } from '../../shell/output-blob.ts';
import { addOutput, checkPage, pagesToDraw } from './plan.ts';

const DPI: Record<string, number> = { '72': 72, '150': 150, '300': 300, '600': 600 };
const JPEG_QUALITY = 90;

async function load(bytes: ArrayBuffer): Promise<{ doc: PDFDocumentProxy; destroy: () => Promise<void> }> {
  const task = openPdfJs(bytes, 100_000_000);
  try {
    return { doc: await task.promise, destroy: () => task.destroy() };
  } catch (err) {
    await task.destroy();
    if (err instanceof Error && err.name === 'PasswordException') throw new ToolError('locked', 0);
    throw new ToolError('damaged', 0);
  }
}

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length === 0) throw new ToolError('no-input');
  const dpi = DPI[String(options.dpi)] ?? 150;
  const png = options.format === 'png';
  const ranges = parsePages(String(options.pages ?? ''));
  const { doc, destroy } = await load(input.files[0]!.bytes);
  try {
    const pages = pagesToDraw(ranges, doc.numPages);
    const files: OutputFile[] = [];
    let held = 0;
    for (const [n, index] of pages.entries()) {
      ctx.progress(n / pages.length);
      let page;
      try {
        page = await doc.getPage(index + 1);
      } catch {
        throw new ToolError('damaged', 0);
      }
      const base = page.getViewport({ scale: 1 });
      const size = checkPage(base.width, base.height, dpi);
      const viewport = page.getViewport({ scale: size.scale });
      const canvas = new OffscreenCanvas(size.width, size.height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new ToolError('out-of-memory');
      // Pages are drawn on white, as printed: a PDF page has no background of its own.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
      await page.render({ canvasContext: context as unknown as CanvasRenderingContext2D, canvas: null, viewport, annotationMode: 1 } as unknown as Parameters<typeof page.render>[0]).promise;
      let bytes: ArrayBuffer;
      if (png) {
        bytes = await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer();
      } else {
        const img = context.getImageData(0, 0, size.width, size.height);
        const jpg = await codecs.encodeJpeg({ data: img.data, width: img.width, height: img.height }, JPEG_QUALITY);
        bytes = jpg.slice().buffer;
      }
      canvas.width = canvas.height = 0;
      held = addOutput(held, bytes.byteLength);
      page.cleanup();
      // Into a Blob at once, so 500 page pictures never sit in this worker's memory together.
      files.push(asBlob({ ext: png ? 'png' : 'jpg', from: 0, part: `page-${index + 1}`, type: png ? 'image/png' : 'image/jpeg', bytes }));
    }
    return { files };
  } finally {
    await destroy();
  }
}, previewPdf);
