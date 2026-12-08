// Builds the static site into dist/. Run: npm run build (or npm run build:test for the test pages).
// Pages are plain pre-rendered HTML; JavaScript only adds the working tool (search-pages.md).
import { build, type Metafile } from 'esbuild';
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
import { findTools } from './tools.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const GEN = join(ROOT, '.build');
const includeTestTools = process.env.DESK_TEST_TOOLS === '1';
const beaconToken = process.env.CF_BEACON_TOKEN?.trim() || undefined;
const buildId = process.env.DESK_BUILD_ID?.trim() || undefined;
if (buildId && !/^[0-9a-f]{7,40}$/.test(buildId)) throw new Error('DESK_BUILD_ID must be a commit hash');
if (beaconToken && !/^[a-f0-9]{32}$/i.test(beaconToken)) {
  throw new Error('CF_BEACON_TOKEN must be the 32-character Web Analytics site token');
}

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

async function licences(): Promise<LicenceEntry[]> {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')) as { dependencies?: Record<string, string> };
  const notes = JSON.parse(await readFile(join(ROOT, 'licenses/notes.json'), 'utf8')) as Record<string, string>;
  const manifest = JSON.parse(await readFile(join(ROOT, 'licenses/manifest.json'), 'utf8')) as {
    entries: { name: string; version: string; licence: string; use: string; licenceFile: string; homepage?: string }[];
  };
  await mkdir(join(DIST, 'licenses'), { recursive: true });
  await copyFile(join(ROOT, 'LICENSE'), join(DIST, 'licenses/desk.txt'));
  const entries: LicenceEntry[] = [];
  for (const name of Object.keys(pkg.dependencies ?? {}).sort()) {
    const dir = join(ROOT, 'node_modules', name);
    const dep = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as { version: string; license?: string; homepage?: string };
    const use = notes[name];
    if (!use) throw new Error(`licenses/notes.json has no entry for the dependency ${name}`);
    if (!dep.license) throw new Error(`${name} declares no licence`);
    const file = `${name.replace(/^@/, '').replace(/\//g, '__')}.txt`;
    await copyFile(join(dir, 'LICENSE'), join(DIST, 'licenses', file));
    entries.push({ name, version: dep.version, licence: dep.license, use, file, homepage: dep.homepage });
  }
  for (const e of manifest.entries) {
    const file = e.licenceFile;
    await copyFile(join(ROOT, 'licenses', file), join(DIST, 'licenses', file));
    entries.push({ name: e.name, version: e.version, licence: e.licence, use: e.use, file, homepage: e.homepage });
  }
  return entries;
}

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
  const pageEntries: Record<string, string> = { home: join(ROOT, 'src/site/home.ts'), site: join(ROOT, 'src/styles/site.css') };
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
  };
  const pages = await build({ ...common, entryPoints: pageEntries, splitting: true });
  // Workers are self-contained bundles, so a tool's heavy code never lands in the page's first load.
  const workers = tools.length > 0 ? await build({ ...common, entryPoints: workerEntries, splitting: false }) : null;

  // Every npm package that ends up in the browser bundle, dev dependency or not, for scripts/checks/licenses.ts.
  const bundled = new Set<string>();
  for (const meta of [pages.metafile, workers?.metafile]) {
    for (const input of Object.keys(meta?.inputs ?? {})) {
      const m = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(input);
      if (m) bundled.add(m[1]!);
    }
  }
  await writeFile(join(GEN, 'bundled-packages.json'), JSON.stringify([...bundled].sort(), null, 2));

  const assets: Assets = { css: outputFor(pages.metafile, pageEntries.site!), fonts: PRELOAD_FONTS };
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
      scripts: visible.length > 0 ? [outputFor(pages.metafile, pageEntries.home!)] : [],
      jsonLd: [homeLd()],
      assets,
      beaconToken,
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
        assets,
        beaconToken,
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
        body: toolPageBody(def, outputFor(workers!.metafile, workerEntries[`worker-${def.slug}`]!), related),
        scripts: [outputFor(pages.metafile, pageEntries[`tool-${def.slug}`]!)],
        jsonLd: [toolBreadcrumbLd(def)],
        noindex: Boolean(def.testOnly),
        assets,
        beaconToken: def.testOnly ? undefined : beaconToken,
        buildId,
      }),
    );
    if (!def.testOnly) sitemap.push(`/${def.slug}`);
  }

  await writePage(
    'privacy.html',
    renderDocument({
      path: '/privacy',
      title: 'Privacy: your files never leave your device | Desk',
      description: 'How Desk handles your files: they are processed in your browser and stay on your device. Desk doesn\'t set cookies or use trackers.',
      body: privacyBody(),
      assets,
      beaconToken,
      buildId,
    }),
  );
  await writePage(
    'licenses.html',
    renderDocument({
      path: '/licenses',
      title: 'Licences for the code and fonts Desk uses | Desk',
      description: 'The open-source code and fonts that Desk sends to your browser, with their licences.',
      body: licencesBody(await licences()),
      assets,
      beaconToken,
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
      beaconToken,
      buildId,
    }),
  );

  await writePage(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
      .map((p) => `  <url><loc>${canonical(p)}</loc></url>`)
      .join('\n')}\n</urlset>\n`,
  );

  console.log(`Built ${tools.length} tool page(s)${includeTestTools ? ' including test pages' : ''} into dist/.`);
}

await main();
