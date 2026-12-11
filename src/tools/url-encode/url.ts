// URL encode and decode (percent-encoding, UTF-8). Pure, so it can be tested in Node.

export type Scope = 'component' | 'full';

export function encodeUrl(text: string, scope: Scope, spaceAsPlus: boolean): string {
  // A lone half of an emoji (a broken surrogate) cannot be encoded: it becomes U+FFFD first.
  const safe = text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
  const out = scope === 'component' ? encodeURIComponent(safe) : encodeURI(safe);
  return spaceAsPlus ? out.replace(/%20/g, '+') : out;
}

export type DecodeResult = { ok: true; text: string } | { ok: false; at: number };

/**
 * Decode %XX sequences as UTF-8. Unlike decodeURIComponent, which only says "malformed", this finds the
 * position of the first bad sequence: a % without two hex digits, or bytes that are not valid UTF-8.
 */
export function decodeUrl(text: string, plusAsSpace: boolean): DecodeResult {
  const src = plusAsSpace ? text.replace(/\+/g, ' ') : text;
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let out = '';
  let i = 0;
  while (i < src.length) {
    const pct = src.indexOf('%', i);
    if (pct === -1) {
      out += src.slice(i);
      break;
    }
    out += src.slice(i, pct);
    // A run of %XX sequences is one UTF-8 byte sequence.
    const bytes: number[] = [];
    let j = pct;
    while (src[j] === '%') {
      const hex = src.slice(j + 1, j + 3);
      if (!/^[0-9a-fA-F]{2}$/.test(hex)) return { ok: false, at: j };
      bytes.push(parseInt(hex, 16));
      j += 3;
    }
    try {
      out += decoder.decode(new Uint8Array(bytes));
    } catch {
      return { ok: false, at: pct };
    }
    i = j;
  }
  return { ok: true, text: out };
}
