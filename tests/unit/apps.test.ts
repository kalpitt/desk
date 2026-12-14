// Installable apps (src/site/apps.ts, scripts/apps.ts): every tool has an app name and icons, the icons match their
// drawing, manifests are right, and the offline file lists find every file a page needs.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { closure, distFile } from '../../scripts/apps.ts';
import { iconHash, iconSvgs } from '../../scripts/icons.ts';
import { findTools } from '../../scripts/tools.ts';
import { APP_LABELS, DESK_SHORTCUTS, deskManifest, ICON_SIZES, iconPath, openWith, toolManifest } from '../../src/site/apps.ts';

const ROOT = new URL('../..', import.meta.url).pathname;
const tools = (await findTools(ROOT, { includeTestTools: false })).map((t) => t.def).filter((t) => !t.testOnly);

/** Width and height from a PNG's header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

describe('app names and icons', () => {
  it('every tool has an app name short enough for a home screen, and no name is left over', () => {
    expect(Object.keys(APP_LABELS).sort()).toEqual(tools.map((t) => t.slug).sort());
    for (const [slug, l] of Object.entries(APP_LABELS)) {
      expect(l.short.length, slug).toBeLessThanOrEqual(13);
      for (const word of l.icon) expect(word, slug).toMatch(/^[A-Z0-9 ]{2,8}$/);
    }
  });

  it('every icon is a PNG of the right size, drawn from the current drawing (run node scripts/icons.ts)', () => {
    const drawnFrom = JSON.parse(readFileSync(join(ROOT, 'public/icons/drawn-from.json'), 'utf8')) as Record<string, string>;
    const expected: Record<string, string> = {};
    for (const { app, maskable, svg } of iconSvgs()) {
      for (const s of ICON_SIZES.filter((i) => (i.purpose === 'maskable') === maskable)) {
        const file = iconPath(app, s.suffix).replace('/icons/', '');
        expected[file] = iconHash(svg, s.size);
        expect(pngSize(new Uint8Array(readFileSync(join(ROOT, 'public/icons', file)))), file).toEqual({ width: s.size, height: s.size });
      }
    }
    expect(drawnFrom).toEqual(expected);
  });
});

describe('manifests', () => {
  it("a tool's app opens on its own page and covers only that page", () => {
    for (const t of tools) {
      const m = toolManifest(t);
      expect(m).toMatchObject({ id: `/${t.slug}`, start_url: `/${t.slug}`, scope: `/${t.slug}`, display: 'standalone' });
      expect(m.icons.map((i) => i.purpose)).toEqual(['any', 'any', 'maskable']);
    }
  });

  it('file tools open their own file types from the computer\'s "Open with" menu; others are not in it', () => {
    const bySlug = new Map(tools.map((t) => [t.slug, t]));
    expect(toolManifest(bySlug.get('merge-pdf')!).file_handlers).toEqual([{ action: '/merge-pdf', accept: { 'application/pdf': ['.pdf'] }, launch_type: 'single-client' }]);
    expect(openWith(bySlug.get('png-to-jpg')!)).toEqual({ 'image/png': ['.png'] });
    expect(openWith(bySlug.get('compress-image')!)).toEqual({ 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'] });
    expect(openWith(bySlug.get('extract-zip')!)).toEqual({ 'application/zip': ['.zip'] });
    // Any file at all would put Create ZIP in the menu of every file; text tools take typed text.
    for (const slug of ['create-zip', 'word-counter', 'hash-generator', 'uuid-generator']) {
      expect(toolManifest(bySlug.get(slug)!).file_handlers, slug).toBeUndefined();
    }
    for (const t of tools) {
      for (const h of toolManifest(t).file_handlers ?? []) {
        expect(h.action, t.slug).toBe(`/${t.slug}`);
        for (const exts of Object.values(h.accept)) for (const e of exts) expect(e, t.slug).toMatch(/^\.[a-z]+$/);
      }
    }
  });

  it('the Desk app covers the whole site, with shortcuts to real tools', () => {
    const m = deskManifest(tools, DESK_SHORTCUTS);
    expect(m).toMatchObject({ id: '/', start_url: '/', scope: '/', name: 'Desk' });
    expect(m.shortcuts?.map((s) => s.url)).toEqual(DESK_SHORTCUTS.map((s) => `/${s}`));
  });
});

describe('offline file lists', () => {
  it('follow pages to scripts, scripts to chunks and WebAssembly, and styles to fonts', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'desk-apps-'));
    for (const d of ['assets', 'fonts', 'vendor/qpdf']) mkdirSync(join(dist, d), { recursive: true });
    const put = (path: string, text: string) => writeFileSync(join(dist, path), text);
    put('merge-pdf.html', '<link rel="stylesheet" href="/assets/site-AAA.css"><script src="/assets/tool-BBB.js"></script><div data-worker="/assets/worker-CCC.js"></div><a href="/split-pdf">Split</a>');
    put('split-pdf.html', '<script src="/assets/tool-ZZZ.js"></script>');
    put('assets/site-AAA.css', "@font-face{src:url(/fonts/plex.woff2)} body{background:url(/grid.svg)}");
    put('assets/tool-BBB.js', 'import"./chunk-DDD.js"');
    put('assets/chunk-DDD.js', '');
    put('assets/worker-CCC.js', 'fetch(new URL("./codec-EEE.wasm",import.meta.url));fetch("/vendor/qpdf/qpdf.wasm")');
    put('assets/codec-EEE.wasm', '\0asm');
    put('assets/tool-ZZZ.js', '');
    put('assets/unused-FFF.js', '');
    put('fonts/plex.woff2', '');
    put('vendor/qpdf/qpdf.wasm', '');
    put('grid.svg', '<svg/>');
    expect(await closure(dist, ['/merge-pdf'])).toEqual([
      '/assets/chunk-DDD.js',
      '/assets/codec-EEE.wasm',
      '/assets/site-AAA.css',
      '/assets/tool-BBB.js',
      '/assets/worker-CCC.js',
      '/fonts/plex.woff2',
      '/grid.svg',
      '/merge-pdf',
      '/vendor/qpdf/qpdf.wasm',
    ]);
  });

  it('map site paths to built files', () => {
    expect(distFile('/')).toBe('index.html');
    expect(distFile('/merge-pdf')).toBe('merge-pdf.html');
    expect(distFile('/assets/a-1.js')).toBe('assets/a-1.js');
  });
});
