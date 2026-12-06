import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

export const ROOT = join(import.meta.dirname, '../..');

export async function walk(dir: string, filter: (path: string) => boolean): Promise<string[]> {
  const out: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      out.push(...(await walk(full, filter)));
    } else if (filter(full)) out.push(full);
  }
  return out.sort();
}

export const rel = (p: string) => relative(ROOT, p).split('\\').join('/');

export async function read(p: string) {
  return readFile(p, 'utf8');
}

/** Visible text of an HTML fragment: tags, scripts and styles removed, entities decoded. */
export function htmlText(fragment: string): string {
  return fragment
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function finish(name: string, problems: string[]): void {
  if (problems.length > 0) {
    console.error(`${name}: ${problems.length} problem(s)\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
  console.log(`${name}: OK`);
}
