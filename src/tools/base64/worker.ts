import { ToolError } from '../../shell/errors.ts';
import { sniff, SNIFF_BYTES } from '../../shell/sniff.ts';
import type { FileKind, ToolResult } from '../../shell/types.ts';
import { defineWorker } from '../../shell/worker-host.ts';
import { asUtf8, decodeBase64, encodeBytes, encodeText } from './base64.ts';
import { locate } from '../../shell/locate.ts';
import { ownBuffer } from '../../shell/output-blob.ts';

const EXT: Partial<Record<FileKind, [string, string]>> = {
  pdf: ['pdf', 'application/pdf'],
  png: ['png', 'image/png'],
  jpeg: ['jpg', 'image/jpeg'],
  webp: ['webp', 'image/webp'],
  gif: ['gif', 'image/gif'],
  zip: ['zip', 'application/zip'],
};

defineWorker(async (input, options): Promise<ToolResult> => {
  const urlSafe = options.variant === 'url';
  const decode = options.mode === 'decode';
  if (input.kind === 'files') {
    const f = input.files[0];
    if (!f) throw new ToolError('failed');
    const bytes = new Uint8Array(f.bytes);
    if (!decode) {
      const text = encodeBytes(bytes, urlSafe);
      return { text, metrics: [{ label: 'Characters', value: text.length }] };
    }
    // Decoding a file: the file holds Base64 text.
    const text = asUtf8(bytes);
    if (text === null) throw new ToolError('wrong-type', 0);
    return decodeToResult(text);
  }
  if (input.kind !== 'text') throw new ToolError('failed');
  if (!decode) {
    const text = encodeText(input.text, urlSafe);
    return { text, metrics: [{ label: 'Characters', value: text.length }] };
  }
  return decodeToResult(input.text);
});

function decodeToResult(text: string): ToolResult {
  const r = decodeBase64(text);
  if (!r.ok) {
    const where = locate(text, r.at);
    return {
      notice: 'invalid-input',
      text: where.excerpt,
      metrics: [
        { label: 'Line', value: where.line },
        { label: 'Column', value: where.column },
      ],
    };
  }
  const asText = asUtf8(r.bytes);
  const metrics = [{ label: 'Bytes', value: r.bytes.byteLength }];
  if (asText !== null && !/[\u0000-\u0008\u000e-\u001f]/.test(asText)) {
    return { text: asText, metrics };
  }
  // Not text: give the bytes back as a file, named by what they really are.
  const kind = sniff(r.bytes.subarray(0, SNIFF_BYTES));
  const [ext, type] = (kind !== 'unknown' && EXT[kind]) || ['bin', 'application/octet-stream'];
  const bytes = ownBuffer(r.bytes);
  return { files: [{ ext, type, bytes }], metrics };
}
