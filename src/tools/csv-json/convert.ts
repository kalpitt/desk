// CSV to JSON and JSON to CSV. Pure, so it can be tested in Node.
import { processJson, readableStrings } from '../json-formatter/json.ts';
import { parseCsv, writeCsv, type Delimiter } from './csv.ts';

export type Converted = { ok: true; text: string; rows: number; columns: number } | { ok: false; at: number };

/** "42" → 42, "true" → true, "" → null, only when the text is exactly what JSON would write back. */
function typed(v: string): unknown {
  if (v === '') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v)) {
    const n = Number(v);
    if (Number.isFinite(n) && String(n) === v) return n;
  }
  return v;
}

export function csvToJson(text: string, d: Delimiter, header: boolean, types: boolean): Converted {
  const r = parseCsv(text, d);
  if (!r.ok) return r;
  const rows = r.rows.filter((row) => !(row.length === 1 && row[0] === ''));
  const value = (v: string) => (types ? typed(v) : v);
  // A loop, not Math.max(...rows): spreading a million rows into one call overflows the stack.
  let columns = 0;
  for (const row of rows) if (row.length > columns) columns = row.length;
  if (!header) return { ok: true, text: JSON.stringify(rows.map((row) => row.map(value)), null, 2), rows: rows.length, columns };
  const [head = [], ...body] = rows;
  // Empty or repeated column names get a number that no other column has, so no value is lost.
  const names = Array.from({ length: columns }, (_, i) => (head[i] ?? '').trim() || `column ${i + 1}`);
  const taken = new Set(names);
  const used = new Set<string>();
  const next = new Map<string, number>();
  const keys = names.map((name) => {
    let key = name;
    if (used.has(name)) {
      let n = next.get(name) ?? 2;
      while (taken.has(`${name} ${n}`)) n++;
      next.set(name, n + 1);
      key = `${name} ${n}`;
      taken.add(key);
    }
    used.add(key);
    return JSON.stringify(key);
  });
  // Written by hand: a JavaScript object would move columns named 2023 or 2024 in front of the others.
  const objects = body.map((row) => `  {\n${keys.map((k, i) => `    ${k}: ${JSON.stringify(value(row[i] ?? ''))}`).join(',\n')}\n  }`);
  return { ok: true, text: objects.length === 0 ? '[]' : `[\n${objects.join(',\n')}\n]`, rows: body.length, columns };
}

/** Where the JSON value that starts at `i` ends. For minified, valid JSON. */
function endOf(json: string, i: number): number {
  let depth = 0;
  for (; i < json.length; i++) {
    const c = json[i];
    if (c === '"') {
      for (i++; json[i] !== '"'; i++) if (json[i] === '\\') i++;
    } else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
    else if (depth > 0 || (c !== ',' && c !== ':')) continue;
    // At depth 0: the end of a string, list or object, or the separator after a number, true, false or null.
    if (depth === 0) return c === ',' || c === ':' ? i : i + 1;
    if (depth < 0) return i;
  }
  return i;
}

/** The items of a minified list, or the keys and values of an object in turn, each as its own JSON text. */
function partsOf(json: string): string[] {
  const out: string[] = [];
  for (let i = 1; i < json.length - 1; ) {
    const end = endOf(json, i);
    out.push(json.slice(i, end));
    i = end + 1;
  }
  return out;
}

/** What goes in the cell: text without its quotes, a number exactly as it was typed, and nested values as JSON. */
function cell(json: string | undefined): string {
  if (json === undefined || json === 'null') return '';
  return json[0] === '"' ? (JSON.parse(json) as string) : readableStrings(json);
}

// Works on the text of each value, never on JavaScript numbers or objects: those would round 12345678901234567890,
// shorten 1.10 to 1.1 and move keys such as 2024 in front of the others.
export function jsonToCsv(text: string, d: Delimiter): Converted {
  const json = processJson(text, 'minify', '');
  if (!json.ok) return { ok: false, at: positionOf(text, json.line, json.column) };
  const list = json.text[0] === '[' ? partsOf(json.text) : [json.text];
  if (list.length > 0 && list.every((x) => x[0] === '[')) {
    const rows = list.map((r) => partsOf(r).map(cell));
    return { ok: true, text: writeCsv(rows, d), rows: rows.length, columns: rows.reduce((m, r) => Math.max(m, r.length), 0) };
  }
  // A number, text or list among the objects becomes a row with one "value" column.
  const objects = list.map((x) => {
    if (x[0] !== '{') return new Map([['value', x]]);
    const parts = partsOf(x);
    const o = new Map<string, string>();
    for (let i = 0; i + 1 < parts.length; i += 2) o.set(JSON.parse(parts[i]!) as string, parts[i + 1]!);
    return o;
  });
  // Columns: every key, in the order it first appears.
  const keys = new Set<string>();
  for (const o of objects) for (const k of o.keys()) keys.add(k);
  const columns = [...keys];
  const rows = [columns, ...objects.map((o) => columns.map((k) => cell(o.get(k))))];
  return { ok: true, text: writeCsv(rows, d), rows: list.length, columns: columns.length };
}

/** Turn a line and column (code points, from 1) back into a string index. */
function positionOf(text: string, line: number, column: number): number {
  let i = 0;
  for (let l = 1; l < line; l++) {
    const nl = text.indexOf('\n', i);
    if (nl === -1) break;
    i = nl + 1;
  }
  let c = 1;
  while (c < column && i < text.length) {
    i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
    c++;
  }
  return i;
}
