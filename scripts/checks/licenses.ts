// Licence check (AGENTS.md "Licences"): everything shipped to the browser must use an allowed licence and be
// listed on /licenses with its licence text. "Shipped" means every file esbuild bundled or emitted from node_modules
// (dev dependencies too), every package.json dependency (fonts are copied as they are), and every licenses/manifest.json file.
// LGPL code may ship only as separate, unchanged files from the manifest, never inside our bundles.
// Banned libraries fail even as build tools.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { finish, read, ROOT } from './lib.ts';
import {
  ALLOWED,
  BANNED,
  BANNED_FILES,
  FONT_FILE,
  FONT_ONLY,
  LGPL,
  LICENCE_FILE,
  needsLgpl,
  packageOf,
  spdxAllowed,
  type ShippedRecord,
} from './licence-rules.ts';

export { ALLOWED, spdxAllowed } from './licence-rules.ts';

interface LockEntry {
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
  optional?: boolean;
}

interface ManifestEntry {
  name: string;
  version: string;
  licence: string;
  licenceFile: string;
  sourceUrl?: string;
  source: string;
  shipped: string;
  sha256: string;
}

const isFontPackage = (name: string) => name.startsWith('@fontsource/') || name.startsWith('@fontsource-variable/');
const permissive = (font: boolean) => (id: string) => ALLOWED.has(id) || (font && id === FONT_ONLY);
const sha256 = async (file: string) => createHash('sha256').update(await readFile(file)).digest('hex');

function filesUnder(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(join(dir, name)).isDirectory()) out.push(...filesUnder(join(dir, name), rel));
    else out.push(rel);
  }
  return out;
}

if (import.meta.main) {
  const lock = JSON.parse(await read(join(ROOT, 'package-lock.json'))) as { packages: Record<string, LockEntry> };
  const pkg = JSON.parse(await read(join(ROOT, 'package.json'))) as { dependencies?: Record<string, string> };
  const manifest = JSON.parse(await read(join(ROOT, 'licenses/manifest.json'))) as { entries: ManifestEntry[] };
  const licencesPage = existsSync(join(ROOT, 'dist/licenses.html')) ? await read(join(ROOT, 'dist/licenses.html')) : null;
  const shippedFile = join(ROOT, '.build/shipped.json');
  const shipped = existsSync(shippedFile) ? (JSON.parse(await read(shippedFile)) as ShippedRecord) : null;
  const problems: string[] = [];
  const devNotices: string[] = [];
  if (!licencesPage) problems.push('dist/licenses.html is missing: run npm run build first');
  if (!shipped) problems.push('.build/shipped.json is missing: run npm run build first');
  const listed = (name: string) => licencesPage === null || licencesPage.includes(`>${name}<`);

  // LGPL packages are allowed only when the manifest ships their files separately (same name and version).
  const lgplInManifest = new Set(manifest.entries.filter((e) => needsLgpl(e.licence)).map((e) => `${e.name}@${e.version}`));

  // 1. Every installed package: banned names fail anywhere. Production packages need an allowed licence;
  //    optional ones (platform builds such as @napi-rs/canvas that only Node uses) and dev tools are judged in step 2
  //    if esbuild ever bundles them.
  for (const [path, entry] of Object.entries(lock.packages)) {
    const p = packageOf(path + '/');
    if (!p) continue;
    if (BANNED.test(p.name)) problems.push(`${p.name} is banned (AGENTS.md licences)`);
    const licence = entry.license ?? 'UNKNOWN';
    if (entry.dev || entry.devOptional || entry.optional) {
      if (!spdxAllowed(licence, permissive(false))) devNotices.push(`${p.name}@${entry.version}: ${licence}`);
      continue;
    }
    const font = isFontPackage(p.name);
    if (spdxAllowed(licence, permissive(font))) continue;
    if (needsLgpl(licence, font) && lgplInManifest.has(`${p.name}@${entry.version}`)) continue;
    problems.push(
      needsLgpl(licence, font)
        ? `${p.name}@${entry.version} is LGPL: ship its files separately through licenses/manifest.json (name and version must match), or remove it`
        : `${p.name}@${entry.version} is a production dependency with licence "${licence}", which is not allowed`,
    );
  }

  // 2. What actually ships from node_modules: bundled code and emitted files, plus package.json dependencies.
  const shippedPackages = new Map<string, { name: string; files: string[] }>();
  // A dependency that only provides manifest files (LGPL) is checked as manifest files in step 3, unless esbuild bundled it.
  const viaManifest = new Set(manifest.entries.map((e) => e.name));
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    if (!viaManifest.has(name)) shippedPackages.set(`node_modules/${name}`, { name, files: [] });
  }
  for (const f of shipped?.bundledFiles ?? []) {
    const p = packageOf(f);
    if (!p) continue;
    if (BANNED_FILES.test(f)) problems.push(`${f} is shipped but banned (GPL-based font files)`);
    const e = shippedPackages.get(p.dir) ?? { name: p.name, files: [] };
    e.files.push(f);
    shippedPackages.set(p.dir, e);
  }
  for (const [dir, { name, files }] of shippedPackages) {
    const entry = lock.packages[dir];
    const licence = entry?.license ?? 'UNKNOWN';
    if (BANNED.test(name)) problems.push(`${name} is shipped and banned`);
    const font = isFontPackage(name) || (files.length > 0 && files.every((f) => FONT_FILE.test(f)));
    if (!spdxAllowed(licence, permissive(font))) {
      problems.push(
        needsLgpl(licence, font) && files.length > 0
          ? `${name} is LGPL and esbuild bundled it (${files[0]}): LGPL code may ship only as separate unchanged files listed in licenses/manifest.json`
          : `${name}@${entry?.version} is shipped with licence "${licence}", which is not allowed`,
      );
    }
    const hasOwnText = existsSync(join(ROOT, dir)) && readdirSync(join(ROOT, dir)).some((f) => LICENCE_FILE.test(f));
    const fallback = `${name.replace(/^@/, '').replace(/\//g, '__')}.txt`;
    if (!hasOwnText && !existsSync(join(ROOT, 'licenses/texts', fallback))) {
      problems.push(`${name}: no licence file in the package; add its licence text, copied from its source, as licenses/texts/${fallback}`);
    }
    if (!listed(name)) problems.push(`${name} is shipped but not listed on /licenses`);
  }

  // 3. Manifest files: copied unchanged into dist/vendor/, hash-checked at both ends.
  const vendorFiles = new Set<string>();
  for (const e of manifest.entries) {
    const font = FONT_FILE.test(e.shipped);
    const lgpl = needsLgpl(e.licence, font);
    if (!spdxAllowed(e.licence, permissive(font)) && !lgpl) problems.push(`${e.name} (manifest) has licence "${e.licence}", which is not allowed`);
    if (lgpl && !e.sourceUrl?.startsWith('https://')) problems.push(`${e.name} (manifest) is LGPL and needs sourceUrl: where to get its source code`);
    if (lgpl && !/LESSER GENERAL PUBLIC LICENSE/.test(existsSync(join(ROOT, 'licenses', e.licenceFile)) ? await read(join(ROOT, 'licenses', e.licenceFile)) : '')) {
      problems.push(`${e.name} (manifest): licenses/${e.licenceFile} must hold the full LGPL text`);
    }
    if (BANNED.test(e.name) || BANNED.test(e.source) || BANNED_FILES.test(e.source)) problems.push(`${e.name} (manifest) is banned`);
    if (!e.shipped.startsWith('vendor/')) problems.push(`${e.name} (manifest) must ship under vendor/, got ${e.shipped}`);
    if (shipped?.bundledFiles.includes(e.source)) problems.push(`${e.name} (manifest): ${e.source} is also bundled by esbuild; ship it only as a separate file`);
    if (!existsSync(join(ROOT, 'licenses', e.licenceFile))) problems.push(`${e.name}: licenses/${e.licenceFile} is missing`);
    vendorFiles.add(e.shipped);
    const src = join(ROOT, e.source);
    const out = join(ROOT, 'dist', e.shipped);
    if (!existsSync(src)) problems.push(`${e.name}: source file ${e.source} is missing`);
    else if ((await sha256(src)) !== e.sha256) problems.push(`${e.name}: ${e.source} does not match the manifest sha256 (wrong version or changed file)`);
    if (!existsSync(out)) problems.push(`${e.name}: shipped file dist/${e.shipped} is missing`);
    else if ((await sha256(out)) !== e.sha256) problems.push(`${e.name}: dist/${e.shipped} was changed on the way (sha256 differs from the manifest)`);
    if (!listed(e.name)) problems.push(`${e.name} (manifest) is not listed on /licenses`);
  }

  // 4. Nothing else ships: dist/assets/ holds only esbuild's output, dist/vendor/ only manifest files.
  if (shipped) {
    const outputs = new Set(shipped.outputs);
    for (const f of filesUnder(join(ROOT, 'dist/assets'), 'assets')) {
      if (!outputs.has(f)) problems.push(`dist/${f} was not written by esbuild, so the licence check cannot see where it came from`);
    }
    for (const f of filesUnder(join(ROOT, 'dist/vendor'), 'vendor')) {
      if (!vendorFiles.has(f)) problems.push(`dist/${f} is not in licenses/manifest.json`);
    }
  }

  if (devNotices.length > 0) {
    console.log(`Build tools and optional packages (not shipped) with other licences, for information:\n  ${devNotices.join('\n  ')}`);
  }
  finish('Licences', problems);
}

export { LGPL };
