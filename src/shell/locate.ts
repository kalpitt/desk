// Where in a text something is: line and column, and the line itself with a ^ under the spot.
// Used by tools that point at a problem in pasted text (JSON formatter, Base64, CSV).

export interface Place {
  line: number;
  column: number;
  /** The line with the problem and a ^ under it. */
  excerpt: string;
}

/** Line and column (in code points, from 1) of a position, and the line itself with a caret under the column. */
export function locate(text: string, at: number): Place {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < at && i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0x0a || (c === 0x0d && text.charCodeAt(i + 1) !== 0x0a)) {
      line++;
      lineStart = i + 1;
    }
  }
  let lineEnd = text.slice(lineStart).search(/[\r\n]/);
  lineEnd = lineEnd === -1 ? text.length : lineStart + lineEnd;
  const before = [...text.slice(lineStart, Math.min(at, lineEnd))];
  const column = before.length + 1;
  // Long lines (minified JSON) are cut to 60 characters on each side of the problem.
  const all = [...text.slice(lineStart, lineEnd)];
  const from = Math.max(0, column - 1 - 60);
  const shown = all.slice(from, column - 1 + 60).join('').replace(/\t/g, ' ');
  const lead = from > 0 ? '…' : '';
  const excerpt = `${lead}${shown}${column - 1 + 60 < all.length ? '…' : ''}\n${' '.repeat(lead.length + column - 1 - from)}^`;
  return { line, column, excerpt };
}
