import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { formatReport, hashAll, hashPieces } from './hash.ts';

defineWorker(async (input, options, ctx) => {
  const expected = String(options.expected ?? '');
  if (input.kind === 'blobs') {
    // A chosen file: read from disk in pieces, never whole.
    const f = input.files[0];
    if (!f) throw new ToolError('failed');
    const r = await hashPieces(
      f.size,
      async (start, end) => {
        const piece = new Uint8Array(await f.blob.slice(start, end).arrayBuffer());
        if (piece.length !== end - start) throw new ToolError('damaged', 0);
        return piece;
      },
      expected,
      (share) => ctx.progress(share),
    );
    return { text: formatReport(r), metrics: [{ label: 'Bytes hashed', value: f.size }] };
  }
  let bytes: Uint8Array;
  if (input.kind === 'files') {
    const f = input.files[0];
    if (!f) throw new ToolError('failed');
    bytes = new Uint8Array(f.bytes);
  } else if (input.kind === 'text') bytes = new TextEncoder().encode(input.text);
  else throw new ToolError('failed');
  const r = hashAll(bytes, expected);
  return { text: formatReport(r), metrics: [{ label: 'Bytes hashed', value: bytes.byteLength }] };
});
