// Installable apps, at build time (docs/ARCHITECTURE.md, "Apps"): writes each app's web app manifest under
// dist/apps/, the offline page, and the service worker dist/sw.js with the list of files each app needs offline.
// Called by scripts/build.ts once every page is written.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolDefinition } from '../src/shell/types.ts';
import type { OfflinePlan } from '../src/app/plan.ts';
import { DESK_SHORTCUTS, deskManifest, manifestPath, toolManifest, warmUpPath } from '../src/site/apps.ts';

/** The app a page belongs to: "desk" for the home, category and privacy pages, else the tool's slug. */
export const DESK_APP = 'desk';
export const OFFLINE_PAGE = '/offline';

/**
 * Files a page may load, found by name, so nothing the build makes is missed: hashed code, WASM and fonts, and the
 * app's own manifest and icons (browsers load those too, also with no internet).
 */
const FOLDERS = ['assets', 'fonts', 'vendor', 'apps', 'icons'] as const;
/** Files in the site's top folder that styles point at. */
const TOP_FILES = ['favicon.svg', 'grid.svg'] as const;
const TEXT = /\.(html|js|mjs|css|webmanifest)$/;

/** Path on the site ("/merge-pdf") to the file in dist/. */
export function distFile(path: string): string {
  if (path === '/') return 'index.html';
  if (/\.[a-z0-9]+$/i.test(path)) return path.slice(1);
  return `${path.slice(1)}.html`;
}

/**
 * Every file a set of pages needs: each page, then every file named inside a page, script or style sheet, and so on.
 * The build names files with a content hash, so a file's name only ever appears where it is really used.
 */
export async function closure(dist: string, pages: readonly string[]): Promise<string[]> {
  const known = new Map<string, string>();
  for (const folder of FOLDERS) {
    let names: string[] = [];
    try {
      names = readdirSync(join(dist, folder), { recursive: true, encoding: 'utf8' });
    } catch {
      continue;
    }
    for (const n of names) if (/\.[a-z0-9]+$/i.test(n)) known.set(n.split('/').pop()!, `/${folder}/${n.split('\\').join('/')}`);
  }
  for (const f of TOP_FILES) known.set(f, `/${f}`);

  const out = new Set<string>(pages);
  const queue = [...pages];
  while (queue.length > 0) {
    const path = queue.pop()!;
    const file = distFile(path);
    if (!TEXT.test(file)) continue;
    const text = await readFile(join(dist, file), 'utf8');
    for (const [name, p] of known) {
      if (!out.has(p) && text.includes(name)) {
        out.add(p);
        queue.push(p);
      }
    }
  }
  return [...out].sort();
}

export interface AppsInput {
  dist: string;
  root: string;
  tools: readonly ToolDefinition[];
  /** Category pages, such as "/pdf". */
  categoryPages: readonly string[];
}

export async function writeApps({ dist, root, tools, categoryPages }: AppsInput): Promise<void> {
  const visible = tools.filter((t) => !t.testOnly);
  await mkdir(join(dist, 'apps'), { recursive: true });
  const manifests: [string, unknown][] = [[DESK_APP, deskManifest(visible, DESK_SHORTCUTS)]];
  for (const t of visible) manifests.push([t.slug, toolManifest(t)]);
  for (const [app, m] of manifests) await writeFile(join(dist, manifestPath(app).slice(1)), JSON.stringify(m, null, 2) + '\n');

  const shared = await closure(dist, [OFFLINE_PAGE]);
  const apps: Record<string, string[]> = { [DESK_APP]: await closure(dist, ['/', ...categoryPages, '/privacy']) };
  for (const t of visible) apps[t.slug] = await closure(dist, [`/${t.slug}`]);
  // The code a tool runs with, for its page to fetch in the background (src/app/app.ts, warmUp): once it is in the
  // browser's own cache, the tool keeps working in that tab if the connection drops. Pages, styles and fonts are
  // left out: the page has loaded them already.
  for (const t of visible) {
    const code = apps[t.slug]!.filter((f) => /^\/assets\/.+\.(js|wasm)$/.test(f));
    await writeFile(join(dist, warmUpPath(t.slug).slice(1)), JSON.stringify(code) + '\n');
  }

  const hash = createHash('sha256');
  const every = new Set([...shared, ...Object.values(apps).flat()]);
  for (const p of [...every].sort()) {
    hash.update(`${p}\n`);
    hash.update(await readFile(join(dist, distFile(p))));
  }
  const plan: OfflinePlan = { version: hash.digest('hex').slice(0, 16), shared, apps, offlinePage: OFFLINE_PAGE };

  await build({
    entryPoints: [join(root, 'src/app/sw.ts')],
    outfile: join(dist, 'sw.js'),
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['chrome111', 'edge111', 'firefox115', 'safari16.4'],
    define: { DESK_PLAN: JSON.stringify(plan) },
    legalComments: 'none',
    logLevel: 'warning',
    absWorkingDir: root,
  });
}
