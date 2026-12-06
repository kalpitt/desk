// Decision 16b: a tool page's own text must not be more than about 50% the same as another tool page's.
// Only tool-specific text counts (data-tool-text). ToolShell and shared privacy text are excluded.
// Tune THRESHOLD after the first 10 tool pages (Kalpit, 6 Dec 2026); changing it waits for Kalpit.
import { join } from 'node:path';
import { finish, htmlText, read, rel, ROOT, walk } from './lib.ts';

export const THRESHOLD = 0.5;
const N = 4;

function shingles(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}₹]+/gu) ?? [];
  const out = new Set<string>();
  for (let i = 0; i + N <= words.length; i++) out.add(words.slice(i, i + N).join(' '));
  return out;
}

export function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let both = 0;
  for (const s of a) if (b.has(s)) both++;
  return both / (a.size + b.size - both);
}

export function toolText(html: string): string {
  const parts = [...html.matchAll(/<(section|span)[^>]*\bdata-tool-text\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2] ?? '');
  return htmlText(parts.join(' '));
}

if (import.meta.main) {
  const pages = await walk(join(ROOT, 'dist'), (p) => p.endsWith('.html'));
  const tools: { page: string; set: Set<string> }[] = [];
  for (const p of pages) {
    const html = await read(p);
    if (!html.includes('data-tool-shell') || html.includes('name="robots" content="noindex"')) continue;
    tools.push({ page: rel(p), set: shingles(toolText(html)) });
  }
  const problems: string[] = [];
  for (let i = 0; i < tools.length; i++) {
    for (let j = i + 1; j < tools.length; j++) {
      const s = similarity(tools[i]!.set, tools[j]!.set);
      if (s > THRESHOLD) problems.push(`${tools[i]!.page} and ${tools[j]!.page} share ${Math.round(s * 100)}% of their tool text (limit ${THRESHOLD * 100}%)`);
    }
  }
  console.log(`Compared ${tools.length} tool page(s).`);
  finish('Tool page text is distinct', problems);
}
