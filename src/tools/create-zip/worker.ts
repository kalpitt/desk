import { ToolError } from '../../shell/errors.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { buildZip, commonFolder, uniquePaths, type Mode } from './zipper.ts';

defineWorker(async (input, options, ctx) => {
  if (input.kind !== 'blobs' || input.files.length === 0) throw new ToolError('no-input');
  const mode: Mode = options.mode === 'store' ? 'store' : 'normal';
  const { zip, packed, stored } = await buildZip(input.files, mode, (share, file) => ctx.progress(share, { file }));
  const paths = uniquePaths(input.files.map((f) => f.path));
  const file: OutputFile = { ext: 'zip', type: 'application/zip', bytes: new ArrayBuffer(0), blob: zip };
  // Named after the folder when everything came from one, after the file when there is one, otherwise a plain name.
  if (commonFolder(paths) !== null) file.folder = true;
  else if (input.files.length > 1) file.from = -1;
  const before = input.files.reduce((n, f) => n + f.size, 0);
  const result: ToolResult = {
    files: [file],
    sizes: { before, after: zip.size },
    metrics: [
      { label: 'Files', value: input.files.length },
      { label: 'Packed smaller', value: packed },
      { label: 'Stored as they are', value: stored },
    ],
  };
  return result;
});
