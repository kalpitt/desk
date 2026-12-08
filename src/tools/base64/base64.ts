// Base64 encode and decode, UTF-8 safe, standard or URL-safe (RFC 4648). Pure, so it can be tested in Node.

export function encodeBytes(bytes: Uint8Array, urlSafe: boolean): string {
  let out = '';
  // btoa takes a "binary string"; build it in chunks so big files do not overflow the argument limit.
  // Chunks are a multiple of 3 bytes, so no = padding lands in the middle.
  const CHUNK = 3 * 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += btoa(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  }
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out;
}

export function encodeText(text: string, urlSafe: boolean): string {
  return encodeBytes(new TextEncoder().encode(text), urlSafe);
}

export type DecodeResult = { ok: true; bytes: Uint8Array } | { ok: false; at: number };

/**
 * Decode standard or URL-safe Base64, with or without = padding. Spaces and line breaks are ignored,
 * as in e-mail attachments. Anything else that is not Base64 is reported with its position.
 */
export function decodeBase64(input: string): DecodeResult {
  let clean = '';
  let padAt = -1;
  for (let i = 0; i < input.length; i++) {
    const c = input[i] ?? '';
    if (/\s/.test(c)) continue;
    if (c === '=') {
      if (padAt === -1) padAt = clean.length;
      clean += c;
      continue;
    }
    // A letter after padding, or a character outside both alphabets.
    if (padAt !== -1 || !/[A-Za-z0-9+/_-]/.test(c)) return { ok: false, at: i };
    clean += c;
  }
  let body = padAt === -1 ? clean : clean.slice(0, padAt);
  const pad = clean.length - body.length;
  if (pad > 2 || (pad > 0 && (body.length + pad) % 4 !== 0) || body.length % 4 === 1) {
    return { ok: false, at: input.length };
  }
  body = body.replace(/-/g, '+').replace(/_/g, '/');
  body += '='.repeat((4 - (body.length % 4)) % 4);
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { ok: true, bytes };
}

/** The bytes as text if they are valid UTF-8, otherwise null (an image, a PDF, a ZIP...). */
export function asUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return null;
  }
}
