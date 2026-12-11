// AGENTS.md "Voice": banned words, exclamation marks and emoji in the visible text of built pages.
import { join } from 'node:path';
import { finish, htmlText, read, rel, ROOT, walk } from './lib.ts';

const BANNED = /\b(seamless(ly)?|effortless(ly)?|powerful|supercharge[ds]?|elevate[ds]?|oops)\b/gi;
const EMOJI = /\p{Extended_Pictographic}/gu;

const pages = await walk(join(ROOT, 'dist'), (p) => p.endsWith('.html'));
if (pages.length === 0) finish('Voice', ['dist/ has no pages: run npm run build first']);
const problems: string[] = [];
for (const p of pages) {
  const html = await read(p);
  const at = html.indexOf('<body');
  const body = at === -1 ? html : html.slice(at);
  // Visible text plus the title, description and alt texts people read.
  const text = [htmlText(body), ...[...html.matchAll(/(?:content|alt|aria-label|title)="([^"]*)"/g)].map((m) => m[1] ?? '')].join(' ');
  for (const m of text.matchAll(BANNED)) problems.push(`${rel(p)}: banned word "${m[0]}"`);
  for (const m of text.matchAll(EMOJI)) problems.push(`${rel(p)}: emoji "${m[0]}"`);
  const bang = text.match(/[^\s]*![^\s]*/g)?.filter((w) => !/^https?:/.test(w));
  for (const w of bang ?? []) problems.push(`${rel(p)}: exclamation mark in "${w}"`);
}
finish('Voice', problems);
