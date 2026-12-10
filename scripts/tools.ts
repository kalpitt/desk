// Finds and checks every tool definition in src/tools/. Used by the build and by tests.
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ToolDefinition } from '../src/shell/types.ts';

export interface FoundTool {
  dir: string;
  def: ToolDefinition;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(['index', '404', 'privacy', 'licenses', 'assets', 'fonts', 'sitemap', 'robots', 'pdf', 'images', 'text', 'developer', 'security', 'converters']);

export async function findTools(root: string, { includeTestTools }: { includeTestTools: boolean }): Promise<FoundTool[]> {
  const toolsDir = join(root, 'src/tools');
  const found: FoundTool[] = [];
  for (const dir of (await readdir(toolsDir)).sort()) {
    const full = join(toolsDir, dir);
    if (!(await stat(full)).isDirectory()) continue;
    const isTestDir = dir.startsWith('_');
    if (isTestDir && !includeTestTools) continue;
    const mod = (await import(pathToFileURL(join(full, 'tool.ts')).href)) as { default: ToolDefinition };
    const def = mod.default;
    const problems = checkTool(def, dir, isTestDir);
    if (problems.length > 0) throw new Error(`src/tools/${dir}/tool.ts:\n  - ${problems.join('\n  - ')}`);
    found.push({ dir, def });
  }
  const slugs = new Set<string>();
  for (const { def } of found) {
    if (slugs.has(def.slug)) throw new Error(`Two tools use the slug "${def.slug}"`);
    slugs.add(def.slug);
  }
  for (const { def } of found) {
    for (const r of def.related) {
      if (!slugs.has(r)) throw new Error(`${def.slug}: related tool "${r}" does not exist`);
      if (r === def.slug) throw new Error(`${def.slug}: lists itself as related`);
    }
  }
  return found;
}

export function checkTool(t: ToolDefinition, dir: string, isTestDir: boolean): string[] {
  const p: string[] = [];
  if (!SLUG.test(t.slug)) p.push(`slug "${t.slug}" must be lowercase words joined by hyphens`);
  if (RESERVED.has(t.slug)) p.push(`slug "${t.slug}" is reserved`);
  if (!isTestDir && dir !== t.slug) p.push(`folder name "${dir}" must equal the slug "${t.slug}"`);
  if (Boolean(t.testOnly) !== isTestDir) p.push('testOnly tools must live in a folder starting with "_", and only they may');
  if (!/^[A-Z]{3,14}$/.test(t.stamp)) p.push('stamp must be one upper-case word, 3 to 14 letters');
  if (!t.title.endsWith(' | Desk')) p.push('title must end with " | Desk"');
  for (const [k, v] of Object.entries({ name: t.name, description: t.description, lead: t.lead, action: t.action, privacyNote: t.privacyNote })) {
    if (v.trim() === '') p.push(`${k} is empty`);
  }
  if (t.howTo.length < 2) p.push('howTo needs at least 2 steps');
  if (t.whatHappens.length < 1) p.push('whatHappens needs at least 1 fact');
  if (t.questions.length < 1) p.push('questions needs at least 1 question');
  if (!(t.timeoutMs >= 1_000 && t.timeoutMs <= 600_000)) p.push('timeoutMs must be between 1 second and 10 minutes');
  if (t.input.kind === 'files') {
    const i = t.input;
    if (i.accepts.length === 0) p.push('input.accepts is empty');
    if (!(i.maxFiles >= 1)) p.push('input.maxFiles must be at least 1');
    if (!i.multiple && i.maxFiles !== 1) p.push('single-file tools must have maxFiles 1');
    if (!(i.maxFileBytes > 0 && i.maxTotalBytes >= i.maxFileBytes)) p.push('input byte limits are wrong');
  } else if (t.input.kind === 'text' && !(t.input.maxChars > 0)) p.push('input.maxChars must be positive');
  const ids = new Set<string>();
  for (const o of t.options) {
    if (!/^[a-z][a-zA-Z0-9]*$/.test(o.id)) p.push(`option id "${o.id}" must be camelCase`);
    if (ids.has(o.id)) p.push(`option id "${o.id}" is used twice`);
    ids.add(o.id);
    if (o.type === 'select' && !o.choices.some((c) => c.value === o.default)) p.push(`option "${o.id}" default is not one of its choices`);
    if (o.type === 'number' && !(o.min <= o.default && o.default <= o.max)) p.push(`option "${o.id}" default is outside min..max`);
  }
  return p;
}
