// Compare two texts with jsdiff (BSD-3-Clause). Pure, so it can be tested in Node.
import { diffChars, diffLines, diffWords, type ChangeObject } from 'diff';
import { ToolError } from '../../shell/errors.ts';
import type { DiffPart } from '../../shell/types.ts';

export type Unit = 'words' | 'lines' | 'characters';

export interface CompareOptions {
  unit: Unit;
  ignoreCase: boolean;
  ignoreWhitespace: boolean;
}

export interface CompareResult {
  parts: DiffPart[];
  added: number;
  removed: number;
  /** True when a word or character comparison took too long and lines were compared instead. */
  fellBackToLines: boolean;
}

/** A word comparison of two very different long texts can take minutes. Give up after this and compare lines. */
const WORD_BUDGET_MS = 3_000;
const LINE_BUDGET_MS = 6_000;
// Words as the browser's dictionary sees them, so Hindi words with vowel signs stay whole.
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

function toParts(changes: ChangeObject<string>[]): CompareResult {
  const parts: DiffPart[] = [];
  let added = 0;
  let removed = 0;
  for (const c of changes) {
    const kind = c.added ? 'added' : c.removed ? 'removed' : 'same';
    if (kind === 'added') added += c.count;
    if (kind === 'removed') removed += c.count;
    const last = parts.at(-1);
    if (last && last.kind === kind) last.text += c.value;
    else parts.push({ kind, text: c.value });
  }
  return { parts, added, removed, fellBackToLines: false };
}

/** Whether two texts are the same, spaces and line breaks included. Windows and Unix line breaks count as one, and capitals only when asked. */
export function sameText(first: string, second: string, ignoreCase: boolean): boolean {
  const norm = (text: string) => {
    const t = text.replace(/\r\n?/g, '\n');
    return ignoreCase ? t.toLowerCase() : t;
  };
  return norm(first) === norm(second);
}

export function compareTexts(first: string, second: string, o: CompareOptions): CompareResult {
  const a = first.replace(/\r\n?/g, '\n');
  const b = second.replace(/\r\n?/g, '\n');
  if (o.unit !== 'lines') {
    const changes =
      o.unit === 'words'
        ? diffWords(a, b, { ignoreCase: o.ignoreCase, intlSegmenter: segmenter, timeout: WORD_BUDGET_MS })
        : diffChars(a, b, { ignoreCase: o.ignoreCase, timeout: WORD_BUDGET_MS });
    // jsdiff's word comparison never reports a change made only to spaces.
    if (changes) return toParts(changes);
  }
  // Lines: compare normalised copies (spaces collapsed, case lowered, as asked), then show the original lines.
  const norm = (line: string) => {
    const t = o.ignoreWhitespace ? line.replace(/\s+/gu, ' ').trim() : line;
    return o.ignoreCase ? t.toLowerCase() : t;
  };
  const aLines = a.split('\n');
  const bLines = b.split('\n');
  const lines = diffLines(aLines.map(norm).join('\n'), bLines.map(norm).join('\n'), { timeout: LINE_BUDGET_MS });
  if (!lines) throw new ToolError('too-complex');
  let ia = 0;
  let ib = 0;
  const take = (from: string[], at: number, count: number) => {
    const piece = from.slice(at, at + count).join('\n');
    // Every line but the very last of a text ends with a line break.
    return at + count < from.length ? `${piece}\n` : piece;
  };
  const original: ChangeObject<string>[] = lines.map((c) => {
    const count = c.count;
    if (c.added) {
      const value = take(bLines, ib, count);
      ib += count;
      return { ...c, value };
    }
    if (c.removed) {
      const value = take(aLines, ia, count);
      ia += count;
      return { ...c, value };
    }
    const value = take(bLines, ib, count);
    ia += count;
    ib += count;
    return { ...c, value };
  });
  return { ...toParts(original), fellBackToLines: o.unit !== 'lines' };
}
