import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { mergePdfs } from './merge.ts';
import { previewPdf } from './preview.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'files' || input.files.length < 2) throw new ToolError('too-few');
  let pages = 0;
  const merged = await mergePdfs(input.files, {
    fileBookmarks: options.fileBookmarks === true,
    onProgress: (v, file) => ctx.progress(v, file === undefined ? undefined : { file }),
    onPages: (n) => (pages = n),
  });
  // A copy into a buffer of exactly the right size, so it can be moved to the page without extra bytes.
  const bytes = ownBuffer(merged);
  // Merging is not compressing: no "before and after" sizes. The download shows the merged file's size.
  return {
    files: [{ ext: 'pdf', from: 0, type: 'application/pdf', bytes }],
    metrics: [
      { label: 'Files merged', value: input.files.length },
      { label: 'Pages', value: pages },
    ],
  };
}, previewPdf);
