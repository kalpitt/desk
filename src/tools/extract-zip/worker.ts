import { ToolError } from '../../shell/errors.ts';
import { formatBytes } from '../../shell/format.ts';
import { sniff } from '../../shell/sniff.ts';
import type { OutputFile, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { blobSource, listZip, unpackBlob, type LeftOut } from './unzip.ts';

// Pictures get their real type, so ToolShell can show a small preview; everything else downloads as plain bytes.
const PICTURES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const;

const WHY: Record<LeftOut, string> = {
  method: 'packed in a way Desk cannot unpack',
  link: 'a link to another file, not a file',
};

defineWorker(async (input, _options, ctx) => {
  if (input.kind !== 'blobs' || input.files.length === 0) throw new ToolError('no-input');
  // Read piece by piece from the chosen file: the list first, then each item's data as it is unpacked.
  const zip = blobSource(input.files[0]!.blob, 0);
  const { files: entries, folders } = listZip(zip, 0);
  const packedTotal = entries.reduce((n, e) => n + (e.leftOut ? 0 : e.packedSize), 0) || 1;
  let packedDone = 0;
  const files: OutputFile[] = [];
  const lines: string[] = [];
  let leftOut = 0;
  for (const e of entries) {
    if (e.leftOut) {
      leftOut++;
      lines.push(`${e.path} (left out: ${WHY[e.leftOut]})`);
      continue;
    }
    // Each file is unpacked straight into a Blob, 8 MB at a time, which the browser can keep outside this worker's
    // memory (on disk when it is big), so no unpacked file, and no set of them, ever sits whole in memory.
    const typeOf = (head: Uint8Array) => {
      const kind = sniff(head);
      return kind in PICTURES ? PICTURES[kind as keyof typeof PICTURES] : 'application/octet-stream';
    };
    const blob = unpackBlob(zip, e, 0, typeOf, (done) => ctx.progress((packedDone + done) / packedTotal));
    packedDone += e.packedSize;
    ctx.progress(packedDone / packedTotal);
    files.push({ ext: '', name: e.name, type: blob.type, bytes: new ArrayBuffer(0), blob });
    lines.push(`${e.path} (${formatBytes(e.size)})`);
  }
  const result: ToolResult = {
    files,
    metrics: [
      { label: 'Files', value: files.length },
      { label: 'Folders', value: folders },
    ],
  };
  if (leftOut > 0) result.metrics!.push({ label: 'Left out', value: leftOut });
  if (lines.length > 0) result.text = lines.join('\n');
  if (files.length === 0 && leftOut === 0) result.notice = 'no-files';
  else if (leftOut > 0) result.notice = 'left-out';
  return result;
});
