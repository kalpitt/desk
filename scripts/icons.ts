// Draws the app icons into public/icons/ (PNG, which every phone and computer accepts for app icons).
// Run after adding a tool or changing src/site/apps.ts: node scripts/icons.ts
// It needs Playwright's Chromium. tests/unit/apps.test.ts fails when an icon is missing or out of date.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_LABELS, deskIconSvg, ICON_SIZES, toolIconSvg } from '../src/site/apps.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/icons');
const FONT = 'Desk Icon';

/** Hash of an icon's SVG and size, so the unit test can tell when a PNG no longer matches its drawing. */
export function iconHash(svg: string, size: number): string {
  return createHash('sha256').update(`${size}\n${svg}`).digest('hex').slice(0, 16);
}

export function iconSvgs(): { app: string; maskable: boolean; svg: string }[] {
  const out: { app: string; maskable: boolean; svg: string }[] = [];
  for (const maskable of [false, true]) {
    out.push({ app: 'desk', maskable, svg: deskIconSvg({ maskable }) });
    for (const [slug, label] of Object.entries(APP_LABELS)) out.push({ app: slug, maskable, svg: toolIconSvg(label.icon, { maskable, font: FONT }) });
  }
  return out;
}

async function main() {
  const font = await readFile(join(ROOT, 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2'));
  // Loaded here, so tests can use this file's drawing list without starting a browser.
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch(process.env.PW_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PW_CHROMIUM_EXECUTABLE } : {});
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const hashes: Record<string, string> = {};
  await mkdir(OUT, { recursive: true });
  for (const { app, maskable, svg } of iconSvgs()) {
    for (const s of ICON_SIZES.filter((i) => (i.purpose === 'maskable') === maskable)) {
      await page.setViewportSize({ width: s.size, height: s.size });
      await page.setContent(
        `<!doctype html><style>@font-face{font-family:'${FONT}';src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');font-weight:200 800}` +
          `html,body{margin:0}svg{display:block;width:${s.size}px;height:${s.size}px}</style>${svg}`,
      );
      await page.evaluate(() => document.fonts.ready);
      const file = `${app}-${s.suffix}.png`;
      await writeFile(join(OUT, file), await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: s.size, height: s.size } }));
      hashes[file] = iconHash(svg, s.size);
    }
  }
  await browser.close();
  const sorted = Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(join(OUT, 'drawn-from.json'), JSON.stringify(sorted, null, 2) + '\n');
  console.log(`Drew ${Object.keys(sorted).length} icons into public/icons/.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
