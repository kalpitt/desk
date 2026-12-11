// CSV to JSON and JSON to CSV. Pure, so it can be tested in Node.
import { processJson } from '../json-formatter/json.ts';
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
  // Empty or repeated column names get a number, so no value is lost.
  const seen = new Map<string, number>();
  const keys = Array.from({ length: columns }, (_, i) => {
    const base = (head[i] ?? '').trim() || `column ${i + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} ${count}`;
  });
  const objects = body.map((row) => Object.fromEntries(keys.map((k, i) => [k, value(row[i] ?? '')])));
  return { ok: true, text: JSON.stringify(objects, null, 2), rows: body.length, columns };
}

const cell = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function jsonToCsv(text: string, d: Delimiter): Converted {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    const r = processJson(text, 'minify', '');
    return { ok: false, at: r.ok ? 0 : positionOf(text, r.line, r.column) };
  }
  const list = Array.isArray(data) ? data : [data];
  if (list.length > 0 && list.every((x) => Array.isArray(x))) {
    const rows = (list as unknown[][]).map((r) => r.map(cell));
    return { ok: true, text: writeCsv(rows, d), rows: rows.length, columns: rows.reduce((m, r) => Math.max(m, r.length), 0) };
  }
  // A number, text or list among the objects becomes a row with one "value" column.
  const objects: Record<string, unknown>[] = list.map((x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : { value: x }));
  // Columns: every key, in the order it first appears.
  const keys: string[] = [];
  const known = new Set<string>();
  for (const o of objects) {
    for (const k of Object.keys(o)) {
      if (known.has(k)) continue;
      known.add(k);
      keys.push(k);
    }
  }
  // Only the object's own keys: o.constructor or o.toString on an object without that key would be JavaScript's own.
  const rows = [keys, ...objects.map((o) => keys.map((k) => cell(Object.hasOwn(o, k) ? o[k] : undefined)))];
  return { ok: true, text: writeCsv(rows, d), rows: list.length, columns: keys.length };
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
