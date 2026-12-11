// Regex tester. Pure, so it can be tested in Node. A pattern can backtrack for ever on some text:
// ToolShell runs each test in its own worker and terminates it (worker.terminate()) at the time limit.
import { ToolError } from '../../shell/errors.ts';

export interface RegexOptions {
  pattern: string;
  ignoreCase: boolean;
  multiline: boolean;
  dotAll: boolean;
  unicode: boolean;
}

export interface Match {
  text: string;
  line: number;
  column: number;
  groups: { name: string; text: string | undefined }[];
}

export interface RegexResult {
  count: number;
  matches: Match[];
  report: string;
}

/** Only the first matches are listed, so a pattern like "." on a big text does not make a huge report. */
export const MAX_LISTED = 1_000;

export function flagsFor(o: RegexOptions): string {
  return `g${o.ignoreCase ? 'i' : ''}${o.multiline ? 'm' : ''}${o.dotAll ? 's' : ''}${o.unicode ? 'u' : ''}`;
}

export function testRegex(text: string, o: RegexOptions): RegexResult {
  if (o.pattern === '') return { count: 0, matches: [], report: '' };
  let re: RegExp;
  try {
    re = new RegExp(o.pattern, flagsFor(o));
  } catch {
    throw new ToolError('bad-pattern');
  }
  const matches: Match[] = [];
  let count = 0;
  // Line and column of each match, counted in characters (code points) from 1, moving forward only.
  let pos = 0;
  let line = 1;
  let column = 1;
  const advance = (to: number) => {
    while (pos < to) {
      const cp = text.codePointAt(pos) ?? 0;
      const size = cp > 0xffff ? 2 : 1;
      if (cp === 10 || (cp === 13 && text.charCodeAt(pos + 1) !== 10)) {
        line++;
        column = 1;
      } else column++;
      pos += size;
    }
  };
  for (const m of text.matchAll(re)) {
    count++;
    if (matches.length >= MAX_LISTED) continue;
    advance(m.index);
    // Numbered groups first, then named groups by name (a named group is also counted among the numbered ones).
    const groups = m.slice(1).map((g, i) => ({ name: String(i + 1), text: g }));
    for (const [name, g] of Object.entries(m.groups ?? {})) groups.push({ name, text: g });
    matches.push({ text: m[0], line, column, groups });
  }
  return { count, matches, report: report(matches, count) };
}

function report(matches: Match[], count: number): string {
  const lines: string[] = [];
  matches.forEach((m, i) => {
    lines.push(`Match ${i + 1}, line ${m.line}, column ${m.column}: ${JSON.stringify(m.text)}`);
    for (const g of m.groups) lines.push(`  Group ${g.name}: ${g.text === undefined ? '(not matched)' : JSON.stringify(g.text)}`);
  });
  if (count > matches.length) lines.push(`… and ${count - matches.length} more matches, not listed.`);
  return lines.join('\n');
}
