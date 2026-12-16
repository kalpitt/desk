// Builds the static site into dist/. Run: npm run build (or npm run build:test for the test pages).
// Pages are plain pre-rendered HTML; JavaScript only adds the working tool (search-pages.md).
import { build, type Metafile, type Plugin } from 'esbuild';
import { existsSync, readdirSync } from 'node:fs';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../src/site/config.ts';
import { canonical, renderDocument, type Assets } from '../src/site/layout.ts';
import {
  categoryBody,
  categoryLd,
  grouped,
  homeBody,
  homeLd,
  licencesBody,
  notFoundBody,
  privacyBody,
  type LicenceEntry,
} from '../src/site/pages.ts';
import { toolBreadcrumbLd, toolPageBody } from '../src/site/tool-page.ts';
import { FORM_PAGES, FORMS_HUB, formPageBody, formPageLd, formsHubBody, formsHubLd } from '../src/site/forms.ts';
import { LICENCE_FILE, NODE_BUILTINS, packageOf, type ShippedRecord } from './checks/licence-rules.ts';
import { findTools } from './tools.ts';
import { DESK_APP, OFFLINE_PAGE, writeApps } from './apps.ts';
import { offlineBody } from '../src/site/apps.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const GEN = join(ROOT, '.build');
const includeTestTools = process.env.DESK_TEST_TOOLS === '1';
const buildId = process.env.DESK_BUILD_ID?.trim() || undefined;
if (buildId && !/^[0-9a-f]{7,40}$/.test(buildId)) throw new Error('DESK_BUILD_ID must be a commit hash');

const FONT_FILES = [
  ['@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2'],
  ['@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-ext-400-normal.woff2'],
  ['@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2'],
  ['@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-ext-600-normal.woff2'],
  ['@fontsource-variable/bricolage-grotesque', 'bricolage-grotesque-latin-wght-normal.woff2'],
  ['@fontsource-variable/bricolage-grotesque', 'bricolage-grotesque-latin-ext-wght-normal.woff2'],
] as const;
/** Preloaded on every page: the fonts above the fold for Latin text. */
const PRELOAD_FONTS = ['/fonts/ibm-plex-sans-latin-400-normal.woff2', '/fonts/bricolage-grotesque-latin-wght-normal.woff2'];

const BROWSER_TARGET = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];

function outputFor(meta: Metafile | undefined, entry: string): string {
  if (!meta) throw new Error('esbuild returned no metafile');
  const want = relative(ROOT, entry).split('\\').join('/');
  for (const [out, info] of Object.entries(meta.outputs)) {
    if (info.entryPoint === want) return '/' + relative(DIST, join(ROOT, out)).split('\\').join('/');
  }
  throw new Error(`No build output for ${want}`);
}

async function writePage(file: string, content: string) {
  const path = join(DIST, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

interface ManifestEntry {
  name: string;
  version: string;
  licence: string;
  use: string;
  licenceFile: string;
  homepage?: string;
  /** Where the corresponding source code is (required for LGPL). */
  sourceUrl?: string;
  /** The file to ship, relative to the repo root (usually in node_modules). Copied unchanged to dist/<shipped>. */
  source: string;
  shipped: string;
  sha256: string;
}

/**
 * Licence texts of a package: the licence files in its own folder, plus any in the folders between it and
 * each file we ship from it (pdf.js keeps the licences of its WASM decoders next to them in wasm/).
 * Adds licenses/texts/<file> when it exists: the licence of a package that ships none, or an extra licence for
 * code compiled into the package.
 */
async function licenceText(dir: string, files: readonly string[], fallback: string): Promise<string> {
  const folders = new Set([dir]);
  for (const f of files) {
    for (let d = dirname(f); d.startsWith(dir + '/'); d = dirname(d)) folders.add(d);
  }
  const parts: { label: string; text: string }[] = [];
  for (const folder of [...folders].sort()) {
    const abs = join(ROOT, folder);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).filter((n) => LICENCE_FILE.test(n)).sort()) {
      parts.push({ label: relative(join(ROOT, dir), join(abs, name)).split('\\').join('/'), text: await readFile(join(abs, name), 'utf8') });
    }
  }
  // Our own copy: the whole licence for a package that ships none, or an extra licence for code compiled into
  // the package under another licence (zxing-cpp inside zxing-wasm's .wasm files is Apache-2.0).
  const own = join(ROOT, 'licenses/texts', fallback);
  if (existsSync(own)) parts.push({ label: `licenses/texts/${fallback}`, text: await readFile(own, 'utf8') });
  if (parts.length === 0) throw new Error(`${dir} has no licence file: add its licence text as licenses/texts/${fallback}`);
  if (parts.length === 1) return parts[0]!.text;
  return parts.map((p) => `==== ${p.label} ====\n\n${p.text.trim()}\n`).join('\n');
}

/** Every shipped npm package (package.json dependencies plus anything esbuild bundled) and manifest file, with licence texts copied to dist/licenses/. */
async function licences(bundledFiles: readonly string[]): Promise<LicenceEntry[]> {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')) as { dependencies?: Record<string, string> };
  const notes = JSON.parse(await readFile(join(ROOT, 'licenses/notes.json'), 'utf8')) as Record<string, string>;
  const manifest = JSON.parse(await readFile(join(ROOT, 'licenses/manifest.json'), 'utf8')) as { entries: ManifestEntry[] };
  await mkdir(join(DIST, 'licenses'), { recursive: true });
  await copyFile(join(ROOT, 'LICENSE'), join(DIST, 'licenses/desk.txt'));

  // Package folder -> the files shipped from it.
  const packages = new Map<string, { name: string; files: string[] }>();
  // A dependency that only provides manifest files (LGPL) is listed through its manifest entry instead.
  const viaManifest = new Set(manifest.entries.map((e) => e.name));
  for (const name of Object.keys(pkg.dependencies ?? {})) if (!viaManifest.has(name)) packages.set(`node_modules/${name}`, { name, files: [] });
  for (const f of bundledFiles) {
    const p = packageOf(f);
    if (!p) continue;
    const entry = packages.get(p.dir) ?? { name: p.name, files: [] };
    entry.files.push(f);
    packages.set(p.dir, entry);
  }

  const entries: LicenceEntry[] = [];
  const seen = new Set<string>();
  for (const [dir, { name, files }] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
    const dep = JSON.parse(await readFile(join(ROOT, dir, 'package.json'), 'utf8')) as { version: string; license?: string; homepage?: string };
    const use = notes[name];
    if (!use) throw new Error(`licenses/notes.json has no entry for the shipped package ${name}`);
    if (!dep.license) throw new Error(`${name} declares no licence`);
    const base = name.replace(/^@/, '').replace(/\//g, '__');
    const file = seen.has(base) ? `${base}@${dep.version}.txt` : `${base}.txt`;
    seen.add(base);
    await writeFile(join(DIST, 'licenses', file), await licenceText(dir, files, `${base}.txt`));
    entries.push({ name, version: dep.version, licence: dep.license, use, file, homepage: dep.homepage });
  }
  for (const e of manifest.entries) {
    if (!/^vendor\/[\w.@-]+(\/[\w.@-]+)*$/.test(e.shipped)) throw new Error(`licenses/manifest.json: ${e.name} must ship under vendor/, got ${e.shipped}`);
    await mkdir(dirname(join(DIST, e.shipped)), { recursive: true });
    await copyFile(join(ROOT, e.source), join(DIST, e.shipped));
    await copyFile(join(ROOT, 'licenses', e.licenceFile), join(DIST, 'licenses', e.licenceFile));
    // One row per component, even when it ships several files.
    if (entries.some((x) => x.name === e.name && x.version === e.version)) continue;
    entries.push({ name: e.name, version: e.version, licence: e.licence, use: e.use, file: e.licenceFile, homepage: e.homepage, sourceUrl: e.sourceUrl });
  }
  return entries;
}

/**
 * Libraries built for both Node and browsers (Emscripten WASM glue, pdf.js) reach Node's own modules
 * only in code that runs under Node. In the browser bundle those imports become an empty module.
 * Our own code may not import them: the build fails instead.
 */
const nodeBuiltinsStub: Plugin = {
  name: 'node-builtins-stub',
  setup(b) {
    b.onResolve({ filter: NODE_BUILTINS }, (args) => {
      if (!packageOf(args.importer)) return undefined;
      return { path: args.path, namespace: 'node-builtin-stub' };
    });
    b.onLoad({ filter: /.*/, namespace: 'node-builtin-stub' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  },
};

async function main() {
  const tools = await findTools(ROOT, { includeTestTools });
  await rm(DIST, { recursive: true, force: true });
  await rm(GEN, { recursive: true, force: true });
  await mkdir(join(GEN, 'entries'), { recursive: true });
  await cp(join(ROOT, 'public'), DIST, { recursive: true });
  await mkdir(join(DIST, 'fonts'), { recursive: true });
  for (const [pkg, file] of FONT_FILES) {
    await copyFile(join(ROOT, 'node_modules', pkg, 'files', file), join(DIST, 'fonts', file));
  }

  // One small entry per tool page: the tool's data plus ToolShell.
  // `app` runs on every page: installing tools and Desk as apps, and saving them for use without internet (src/app/).
  const pageEntries: Record<string, string> = { home: join(ROOT, 'src/site/home.ts'), site: join(ROOT, 'src/styles/site.css'), app: join(ROOT, 'src/app/app.ts') };
  const workerEntries: Record<string, string> = {};
  for (const { dir, def } of tools) {
    const entry = join(GEN, 'entries', `${def.slug}.ts`);
    await writeFile(
      entry,
      `import def from '../../src/tools/${dir}/tool.ts';\nimport { mountToolShell } from '../../src/shell/mount.ts';\nmountToolShell(def);\n`,
    );
    pageEntries[`tool-${def.slug}`] = entry;
    workerEntries[`worker-${def.slug}`] = join(ROOT, 'src/tools', dir, 'worker.ts');
  }

  const common = {
    bundle: true,
    format: 'esm' as const,
    minify: true,
    target: BROWSER_TARGET,
    outdir: join(DIST, 'assets'),
    entryNames: '[name]-[hash]',
    chunkNames: 'chunk-[hash]',
    assetNames: '[name]-[hash]',
    metafile: true,
    legalComments: 'none' as const,
    logLevel: 'warning' as const,
    absWorkingDir: ROOT,
    // Files in public/ are copied as they are; CSS points at them by absolute path.
    external: ['/fonts/*', '/grid.svg'],
    // `import url from 'pkg/codec.wasm'` ships the file unchanged under a hashed name and gives its URL.
    loader: { '.wasm': 'file', '.ttf': 'file', '.otf': 'file', '.woff': 'file', '.woff2': 'file' } as const,
    plugins: [nodeBuiltinsStub],
  };
  const pages = await build({ ...common, entryPoints: pageEntries, splitting: true });
  // Workers are self-contained bundles, so a tool's heavy code never lands in the page's first load.
  const workers = tools.length > 0 ? await build({ ...common, entryPoints: workerEntries, splitting: false }) : null;
  // The one plain (not module) script: it runs before a tool page is drawn, so a file on its way from the home page
  // never shows the empty drop zone first (src/shell/handoff-mark.ts). A few bytes, cached for good like every asset.
  const markEntry = join(ROOT, 'src/shell/handoff-mark.ts');
  const early = await build({ ...common, format: 'iife', entryPoints: { 'handoff-mark': markEntry }, splitting: false });
  const markScript = outputFor(early.metafile, markEntry);

  // Every file from node_modules that ends up in dist/ (bundled code or a shipped .wasm/font), and every file
  // esbuild wrote, for scripts/checks/licenses.ts. Dev dependencies count too if esbuild bundled them.
  const shipped: ShippedRecord = { bundledFiles: [], outputs: [] };
  for (const meta of [pages.metafile, workers?.metafile, early.metafile]) {
    for (const input of Object.keys(meta?.inputs ?? {})) if (packageOf(input)) shipped.bundledFiles.push(input);
    for (const out of Object.keys(meta?.outputs ?? {})) shipped.outputs.push(relative(DIST, join(ROOT, out)).split('\\').join('/'));
  }
  shipped.bundledFiles = [...new Set(shipped.bundledFiles)].sort();
  shipped.outputs = [...new Set(shipped.outputs)].sort();
  await writeFile(join(GEN, 'shipped.json'), JSON.stringify(shipped, null, 2));

  const assets: Assets = { css: outputFor(pages.metafile, pageEntries.site!), fonts: PRELOAD_FONTS };
  const appScript = outputFor(pages.metafile, pageEntries.app!);
  const visible = tools.map((t) => t.def);
  const bySlug = new Map(visible.map((t) => [t.slug, t]));
  const sitemap: string[] = ['/'];

  await writePage(
    'index.html',
    renderDocument({
      path: '/',
      title: 'Desk: free everyday tools that run in your browser',
      description: 'Free PDF, image, text and developer tools that run in your browser. Your files never leave your device, and you don\'t need an account.',
      body: homeBody(visible),
      scripts: visible.length > 0 ? [outputFor(pages.metafile, pageEntries.home!), appScript] : [appScript],
      jsonLd: [homeLd()],
      app: DESK_APP,
      assets,
      buildId,
    }),
  );

  for (const [c, list] of grouped(visible)) {
    const testOnly = list.every((t) => t.testOnly);
    await writePage(
      `${c}.html`,
      renderDocument({
        path: `/${c}`,
        title: `${CATEGORIES[c].name} tools that run in your browser | Desk`,
        description: `${CATEGORIES[c].blurb} Free, in your browser. Your files never leave your device.`,
        body: categoryBody(c, list),
        jsonLd: [categoryLd(c)],
        noindex: testOnly,
        scripts: [appScript],
        app: DESK_APP,
        assets,
        buildId,
      }),
    );
    if (!testOnly) sitemap.push(`/${c}`);
  }

  for (const { def } of tools) {
    const related = def.related.map((s) => bySlug.get(s)).filter((t) => t !== undefined);
    await writePage(
      `${def.slug}.html`,
      renderDocument({
        path: `/${def.slug}`,
        title: def.title,
        description: def.description,
        body: toolPageBody(def, outputFor(workers!.metafile, workerEntries[`worker-${def.slug}`]!), related, markScript),
        scripts: [outputFor(pages.metafile, pageEntries[`tool-${def.slug}`]!), appScript],
        // Test-only tools are never installable.
        app: def.testOnly ? undefined : def.slug,
        jsonLd: [toolBreadcrumbLd(def)],
        noindex: Boolean(def.testOnly),
        assets,
        buildId,
      }),
    );
    if (!def.testOnly) sitemap.push(`/${def.slug}`);
  }

  // Pages for one limit on an exam or job form, and their hub (src/site/forms.ts). Built only when their tools are.
  const formPages = FORM_PAGES.filter((p) => p.links.every((l) => bySlug.has(l.tool)));
  if (formPages.length > 0) {
    await writePage(
      `${FORMS_HUB.path.slice(1)}.html`,
      renderDocument({
        path: FORMS_HUB.path,
        title: 'Photo, signature and PDF sizes for exam and job forms | Desk',
        description: 'Make a photo, signature or PDF fit the size limit of an online exam or job application form. Free, in your browser. Your files never leave your device.',
        body: formsHubBody(formPages),
        jsonLd: [formsHubLd()],
        scripts: [appScript],
        app: DESK_APP,
        assets,
        buildId,
      }),
    );
    sitemap.push(FORMS_HUB.path);
    for (const p of formPages) {
      await writePage(
        `${p.slug}.html`,
        renderDocument({
          path: `/${p.slug}`,
          title: p.title,
          description: p.description,
          body: formPageBody(p, bySlug, formPages.filter((o) => o !== p)),
          jsonLd: [formPageLd(p)],
          scripts: [appScript],
          app: DESK_APP,
          assets,
          buildId,
        }),
      );
      sitemap.push(`/${p.slug}`);
    }
  }

  await writePage(
    'privacy.html',
    renderDocument({
      path: '/privacy',
      title: 'Privacy: your files never leave your device | Desk',
      description: 'How Desk handles your files: they are processed in your browser and stay on your device. Desk doesn\'t set cookies, and it counts visits anonymously.',
      body: privacyBody(),
      scripts: [appScript],
      app: DESK_APP,
      assets,
      buildId,
    }),
  );
  await writePage(
    'licenses.html',
    renderDocument({
      path: '/licenses',
      title: 'Licences for the code and fonts Desk uses | Desk',
      description: 'The open-source code and fonts that Desk sends to your browser, with their licences.',
      body: licencesBody(await licences(shipped.bundledFiles)),
      assets,
      buildId,
    }),
  );
  sitemap.push('/privacy', '/licenses');
  await writePage(
    '404.html',
    renderDocument({
      path: '/404',
      title: 'Page not found | Desk',
      description: 'This page does not exist on Desk.',
      body: notFoundBody(),
      noindex: true,
      assets,
      buildId,
    }),
  );

  await writePage(
    'offline.html',
    renderDocument({
      path: OFFLINE_PAGE,
      title: 'Not saved on this device | Desk',
      description: 'This page is not saved on this device, and there is no internet connection.',
      body: offlineBody(),
      noindex: true,
      assets,
      buildId,
    }),
  );
  // Manifests for every app, and the service worker with the files each app needs without internet (scripts/apps.ts).
  await writeApps({ dist: DIST, root: ROOT, tools: tools.map((t) => t.def), categoryPages: grouped(visible).map(([c]) => `/${c}`) });

  await writePage(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
      .map((p) => `  <url><loc>${canonical(p)}</loc></url>`)
      .join('\n')}\n</urlset>\n`,
  );

  console.log(`Built ${tools.length} tool page(s)${includeTestTools ? ' including test pages' : ''} into dist/.`);
}

await main();
