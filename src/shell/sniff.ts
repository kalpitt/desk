import type { FileKind } from './types.ts';

/** How many leading bytes sniff() needs. */
export const SNIFF_BYTES = 1024;

function startsWith(b: Uint8Array, sig: readonly number[], offset = 0): boolean {
  if (b.length < offset + sig.length) return false;
  return sig.every((v, i) => b[offset + i] === v);
}

function ascii(s: string): number[] {
  return Array.from(s, (c) => c.charCodeAt(0));
}

/**
 * Work out what a file really is from its first bytes. File names and MIME types are ignored,
 * because a renamed file must not reach a parser that expects something else.
 */
export function sniff(head: Uint8Array): FileKind | 'unknown' {
  const b = head.subarray(0, SNIFF_BYTES);
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8)) return 'webp';
  if (startsWith(b, ascii('GIF87a')) || startsWith(b, ascii('GIF89a'))) return 'gif';
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06])) return 'zip';

  // PDF readers accept up to 1024 bytes of junk before the header.
  const pdfSig = ascii('%PDF-');
  for (let i = 0; i + pdfSig.length <= b.length; i++) {
    if (startsWith(b, pdfSig, i)) return 'pdf';
  }

  if (b.includes(0)) return 'unknown';
  let text: string;
  try {
    // A cut-off multi-byte character at the end of the sample is fine; invalid bytes elsewhere are not.
    text = new TextDecoder('utf-8', { fatal: true }).decode(trimPartialUtf8(b));
  } catch {
    return 'unknown';
  }
  const start = text.replace(/^\uFEFF/, '').trimStart().toLowerCase();
  if (start.startsWith('<svg')) return 'svg';
  if ((start.startsWith('<?xml') || start.startsWith('<!--') || start.startsWith('<!doctype svg')) && start.includes('<svg')) return 'svg';
  return 'text';
}

/** Drop an incomplete UTF-8 sequence at the very end of a sample. */
function trimPartialUtf8(b: Uint8Array): Uint8Array {
  let end = b.length;
  for (let back = 1; back <= 3 && end - back >= 0; back++) {
    const byte = b[end - back];
    if (byte === undefined) break;
    if ((byte & 0xc0) === 0x80) continue; // continuation byte, keep looking for the lead byte
    const need = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1;
    if (need > back) end -= back;
    break;
  }
  return b.subarray(0, end);
}
