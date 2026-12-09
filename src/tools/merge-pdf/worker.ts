import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { mergePdfs } from './merge.ts';
import { previewPdf } from './preview.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length < 2) throw new ToolError('too-few');
  const before = input.files.reduce((n, f) => n + f.bytes.byteLength, 0);
  const merged = await mergePdfs(input.files, { fileBookmarks: options.fileBookmarks === true, onProgress: (v, file) => ctx.progress(v, file === undefined ? undefined : { file }) });
  // A copy into a buffer of exactly the right size, so it can be moved to the page without extra bytes.
  const bytes = merged.slice().buffer;
  return { files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes }], sizes: { before, after: bytes.byteLength } };
}, previewPdf);
