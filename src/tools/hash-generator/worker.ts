import { ToolError } from '../../shell/errors.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { formatReport, hashAll } from './hash.ts';

defineWorker(async (input, options) => {
  let bytes: Uint8Array;
  if (input.kind === 'files') {
    const f = input.files[0];
    if (!f) throw new ToolError('failed');
    bytes = new Uint8Array(f.bytes);
  } else if (input.kind === 'text') bytes = new TextEncoder().encode(input.text);
  else throw new ToolError('failed');
  const r = hashAll(bytes, String(options.expected ?? ''));
  return { text: formatReport(r), metrics: [{ label: 'Bytes hashed', value: bytes.byteLength }] };
});
