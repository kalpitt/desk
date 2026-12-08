// Licence check (PLAN.md Phase 1): everything shipped to the browser must use an allowed licence and be
// listed on /licenses with its licence text. That includes any package esbuild bundles, even a dev dependency. Banned libraries fail even as build tools.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { finish, read, ROOT } from './lib.ts';

export const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);
const FONT_ONLY = 'OFL-1.1';
const BANNED = /(^|\/)(mupdf|ghostscript|gs-wasm|heic2any|libheif|@jsquash\/avif|libavif)/i;

/** True if an SPDX expression is satisfied by allowed licences ("A OR B" needs one, "A AND B" needs both). */
export function spdxAllowed(expr: string, allowed: (id: string) => boolean): boolean {
  const e = expr.trim().replace(/^\((.*)\)$/, '$1');
  if (/\s+OR\s+/i.test(e)) return e.split(/\s+OR\s+/i).some((p) => spdxAllowed(p, allowed));
  if (/\s+AND\s+/i.test(e)) return e.split(/\s+AND\s+/i).every((p) => spdxAllowed(p, allowed));
  return allowed(e);
}

interface LockEntry {
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
  optional?: boolean;
}

if (import.meta.main) {
  const lock = JSON.parse(await read(join(ROOT, 'package-lock.json'))) as { packages: Record<string, LockEntry> };
  const manifest = JSON.parse(await read(join(ROOT, 'licenses/manifest.json'))) as {
    entries: { name: string; version: string; licence: string; licenceFile: string; shipped: string; sha256: string }[];
  };
  const licencesPage = existsSync(join(ROOT, 'dist/licenses.html')) ? await read(join(ROOT, 'dist/licenses.html')) : null;
  const problems: string[] = [];
  const devNotices: string[] = [];
  if (!licencesPage) problems.push('dist/licenses.html is missing: run npm run build first');

  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path.startsWith('node_modules/')) continue;
    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (BANNED.test(name)) problems.push(`${name} is banned (AGENTS.md licences)`);
    const licence = entry.license ?? 'UNKNOWN';
    const shipped = !entry.dev && !entry.devOptional;
    if (!shipped) {
      if (!spdxAllowed(licence, (id) => ALLOWED.has(id))) devNotices.push(`${name}@${entry.version}: ${licence}`);
      continue;
    }
    const isFont = name.startsWith('@fontsource/') || name.startsWith('@fontsource-variable/');
    if (!spdxAllowed(licence, (id) => ALLOWED.has(id) || (isFont && id === FONT_ONLY))) {
      problems.push(`${name}@${entry.version} is shipped with licence "${licence}", which is not allowed`);
    }
    const dir = join(ROOT, path);
    if (!existsSync(dir) || !readdirSync(dir).some((f) => /^(licen[cs]e|copying|ofl)/i.test(f))) {
      problems.push(`${name}: no licence file in the package, so /licenses cannot ship its text`);
    }
    if (licencesPage && !licencesPage.includes(`>${name}<`)) problems.push(`${name} is shipped but not listed on /licenses`);
  }

  // Packages esbuild actually bundled (written by scripts/build.ts), even if package.json lists them as dev only.
  const bundledFile = join(ROOT, '.build/bundled-packages.json');
  if (!existsSync(bundledFile)) problems.push('.build/bundled-packages.json is missing: run npm run build first');
  else {
    for (const name of JSON.parse(await read(bundledFile)) as string[]) {
      const entry = lock.packages[`node_modules/${name}`];
      const licence = entry?.license ?? 'UNKNOWN';
      if (BANNED.test(name)) problems.push(`${name} is bundled and banned`);
      const isFont = name.startsWith('@fontsource/') || name.startsWith('@fontsource-variable/');
      if (!spdxAllowed(licence, (id) => ALLOWED.has(id) || (isFont && id === FONT_ONLY))) problems.push(`${name} is bundled into the site with licence "${licence}", which is not allowed`);
      if (licencesPage && !licencesPage.includes(`>${name}<`)) problems.push(`${name} is bundled into the site but not listed on /licenses`);
    }
  }

  for (const e of manifest.entries) {
    if (!spdxAllowed(e.licence, (id) => ALLOWED.has(id))) problems.push(`${e.name} (manifest) has licence "${e.licence}", which is not allowed`);
    if (BANNED.test(e.name)) problems.push(`${e.name} (manifest) is banned`);
    if (!existsSync(join(ROOT, 'licenses', e.licenceFile))) problems.push(`${e.name}: licenses/${e.licenceFile} is missing`);
    const file = join(ROOT, 'dist', e.shipped);
    if (!existsSync(file)) problems.push(`${e.name}: shipped file dist/${e.shipped} is missing`);
    else {
      const hash = createHash('sha256').update(await import('node:fs/promises').then((fs) => fs.readFile(file))).digest('hex');
      if (hash !== e.sha256) problems.push(`${e.name}: dist/${e.shipped} has sha256 ${hash}, manifest says ${e.sha256}`);
    }
    if (licencesPage && !licencesPage.includes(`>${e.name}<`) && !licencesPage.includes(`>${e.name}</a>`)) {
      problems.push(`${e.name} (manifest) is not listed on /licenses`);
    }
  }

  if (devNotices.length > 0) {
    console.log(`Build and test tools (not shipped) with other licences, for information:\n  ${devNotices.join('\n  ')}`);
  }
  finish('Licences', problems);
}
