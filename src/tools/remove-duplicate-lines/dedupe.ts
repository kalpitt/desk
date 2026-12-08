// Remove duplicate lines, keeping the first time each line appears. Pure, so it can be tested in Node.

export interface DedupeOptions {
  caseSensitive: boolean;
  /** Treat lines as the same when they differ only in spaces at the start or end. */
  ignoreEdgeSpaces: boolean;
  removeEmpty: boolean;
}

export interface DedupeResult {
  text: string;
  removed: number;
  kept: number;
}

const BREAK = /\r\n|[\r\n\u2028\u2029]/u;

export function dedupeLines(text: string, o: DedupeOptions): DedupeResult {
  const seen = new Set<string>();
  const out: string[] = [];
  let removed = 0;
  const lines = text.split(BREAK);
  // A final line break does not make an extra empty line.
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  for (const line of lines) {
    if (o.removeEmpty && line.trim() === '') {
      removed++;
      continue;
    }
    let key = o.ignoreEdgeSpaces ? line.trim() : line;
    // NFC, so "é" typed as one character and as e + accent count as the same line.
    key = key.normalize('NFC');
    if (!o.caseSensitive) key = key.toLowerCase();
    if (seen.has(key)) {
      removed++;
      continue;
    }
    seen.add(key);
    out.push(line);
  }
  return { text: out.join('\n'), removed, kept: out.length };
}
