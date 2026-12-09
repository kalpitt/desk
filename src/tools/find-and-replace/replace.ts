// Find and replace. Pure, so it can be tested in Node. A regular expression can take forever on some text
// (catastrophic backtracking): ToolShell runs every job in its own worker and terminates it at the time limit.
import { ToolError } from '../../shell/errors.ts';

export interface ReplaceOptions {
  find: string;
  replace: string;
  regex: boolean;
  caseSensitive: boolean;
  wholeWords: boolean;
}

export interface ReplaceResult {
  text: string;
  count: number;
}

const WORD_CHAR = '[\\p{L}\\p{M}\\p{N}_]';

function escapeRegex(s: string): string {
  // Only syntax characters and '/' may be escaped under the 'u' flag: '\-' is an error there.
  return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
}

export function buildPattern(o: ReplaceOptions): RegExp {
  let source = o.regex ? o.find : escapeRegex(o.find);
  // Whole words work for every script: no letter, mark, digit or _ may touch the match on either side.
  if (o.wholeWords) source = `(?<!${WORD_CHAR})(?:${source})(?!${WORD_CHAR})`;
  try {
    return new RegExp(source, `gu${o.caseSensitive ? '' : 'i'}`);
  } catch {
    throw new ToolError('bad-pattern');
  }
}

export function findAndReplace(text: string, o: ReplaceOptions): ReplaceResult {
  if (o.find === '') return { text, count: 0 };
  const re = buildPattern(o);
  if (!o.regex) {
    // Plain mode: the replacement is used exactly as typed, so "$1" stays "$1".
    let count = 0;
    const out = text.replace(re, () => {
      count++;
      return o.replace;
    });
    return { text: out, count };
  }
  // Regex mode: $1, $<name>, $& and $$ in the replacement work exactly as in JavaScript.
  let count = 0;
  for (const _ of text.matchAll(re)) count++;
  return { text: count === 0 ? text : text.replace(re, o.replace), count };
}
