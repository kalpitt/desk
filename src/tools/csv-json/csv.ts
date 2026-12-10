// CSV (RFC 4180) reading and writing. Pure, so it can be tested in Node. Linear: one pass, no regex backtracking.

export type Delimiter = ',' | ';' | '\t' | '|';
export const DELIMITERS: readonly Delimiter[] = [',', ';', '\t', '|'];

export type ParseResult = { ok: true; rows: string[][] } | { ok: false; at: number };

/**
 * Guess the delimiter from the first lines: the one that appears outside quotes the same number of times
 * on each line, and most often. Comma when nothing fits.
 */
export function detectDelimiter(text: string): Delimiter {
  const sample = text.slice(0, 20_000);
  let best: Delimiter = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const counts: number[] = [];
    let n = 0;
    let quoted = false;
    for (let i = 0; i < sample.length && counts.length < 10; i++) {
      const c = sample[i];
      if (c === '"') quoted = !quoted;
      else if (!quoted && c === d) n++;
      else if (!quoted && c === '\n') {
        counts.push(n);
        n = 0;
      }
    }
    if (n > 0 || counts.length === 0) counts.push(n);
    const first = counts[0] ?? 0;
    if (first === 0) continue;
    const consistent = counts.filter((x) => x === first).length / counts.length;
    const score = consistent * 100 + first;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export function parseCsv(text: string, d: Delimiter): ParseResult {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = text.length;
  let fieldStarted = false;
  while (i < n) {
    const c = text[i];
    if (c === '"' && field === '' && !fieldStarted) {
      const open = i;
      i++;
      for (;;) {
        if (i >= n) return { ok: false, at: open };
        const q = text[i];
        if (q === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += q;
        i++;
      }
      fieldStarted = true;
      // After a closing quote only a delimiter or the end of the line may follow.
      const next = text[i];
      if (i < n && next !== d && next !== '\n' && next !== '\r') return { ok: false, at: i };
      continue;
    }
    if (c === d) {
      row.push(field);
      field = '';
      fieldStarted = false;
      i++;
    } else if (c === '\n' || c === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      field += c;
      fieldStarted = true;
      i++;
    }
  }
  if (fieldStarted || field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return { ok: true, rows };
}

function quote(value: string, d: Delimiter): string {
  return value.includes(d) || /["\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function writeCsv(rows: readonly (readonly string[])[], d: Delimiter): string {
  return rows.map((r) => r.map((v) => quote(v, d)).join(d)).join('\r\n');
}
