// Sort lines. Pure, so it can be tested in Node. Uses Intl.Collator, which knows Hindi and English alphabetical order.

export const ORDERS = ['az', 'za', 'natural', 'numberAsc', 'numberDesc', 'shortest', 'longest', 'reverse'] as const;
export type Order = (typeof ORDERS)[number];

export interface SortOptions {
  order: Order;
  caseSensitive: boolean;
  removeEmpty: boolean;
}

const BREAK = /\r\n|[\r\n\u2028\u2029]/u;
// The first number in a line: "-12.5", "1,00,000" (Indian grouping) or "1,000,000". Commas between digits are ignored.
// A minus sign counts only at the start or after a space or bracket, so "item-10" is 10, not -10. Commas count only
// as thousands groups, Western (1,000,000) or Indian (10,00,000), so "10,20" is 10, not 1020. The minus may stand in
// front of a currency sign (-₹500), and a number may start with its decimal point (.5).
const NUMBER = /(?:(?<![\p{L}\p{N}])[-−]\p{Sc}?)?(?:(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.\d+)?|(?<![\p{L}\p{N}.])\.\d+)/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function firstNumber(line: string): number | null {
  // Hindi digits count too: ५०० is 500.
  const m = NUMBER.exec(line.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966)));
  if (!m) return null;
  const n = Number(m[0].replace(/[,\p{Sc}]/gu, '').replace('−', '-'));
  return Number.isFinite(n) ? n : null;
}

function length(line: string): number {
  let n = 0;
  for (const _ of graphemes.segment(line)) n++;
  return n;
}

export function sortLines(text: string, o: SortOptions): string {
  let lines = text.split(BREAK);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  if (o.removeEmpty) lines = lines.filter((l) => l.trim() !== '');
  // Unicode's default alphabet order: Hindi letters follow Hindi dictionary order, and English comes before Hindi
  // in every browser. (A Hindi locale would put Hindi first in some browsers and not others.)
  const collator = new Intl.Collator('en', {
    numeric: o.order === 'natural',
    sensitivity: o.caseSensitive ? 'variant' : 'base',
    caseFirst: o.caseSensitive ? 'upper' : 'false',
  });
  const byText = (a: string, b: string) => collator.compare(a, b);
  // Array.prototype.sort is stable, so equal lines keep their original order.
  switch (o.order) {
    case 'az':
    case 'natural':
      return lines.sort(byText).join('\n');
    case 'za':
      return lines.sort((a, b) => byText(b, a)).join('\n');
    case 'numberAsc':
    case 'numberDesc': {
      const sign = o.order === 'numberAsc' ? 1 : -1;
      const keyed = lines.map((line) => ({ line, n: firstNumber(line) }));
      // Lines without a number go last, in their original order.
      keyed.sort((a, b) => (a.n === null ? (b.n === null ? 0 : 1) : b.n === null ? -1 : sign * (a.n - b.n)));
      return keyed.map((k) => k.line).join('\n');
    }
    case 'shortest':
    case 'longest': {
      const sign = o.order === 'shortest' ? 1 : -1;
      const keyed = lines.map((line) => ({ line, n: length(line) }));
      keyed.sort((a, b) => sign * (a.n - b.n));
      return keyed.map((k) => k.line).join('\n');
    }
    case 'reverse':
      return lines.reverse().join('\n');
  }
}
