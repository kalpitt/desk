// Draws public/og.png: the 1200 x 630 picture that WhatsApp, Instagram, LinkedIn and X show when a Desk link is shared.
// Run after changing the drawing below: node scripts/og-image.ts
// It needs Playwright's Chromium. tests/unit/og-image.test.ts fails when the picture no longer matches this drawing.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** The drawing, as a page. Fonts are passed in as data URLs so the picture does not depend on what is installed. */
export function ogHtml(fonts: { heading: string; body: string; bodyBold: string }): string {
  return `<!doctype html><html><head><style>
@font-face{font-family:H;src:url(${fonts.heading}) format('woff2');font-weight:200 800}
@font-face{font-family:B;src:url(${fonts.body}) format('woff2');font-weight:400}
@font-face{font-family:B;src:url(${fonts.bodyBold}) format('woff2');font-weight:600}
html,body{margin:0;width:${OG_WIDTH}px;height:${OG_HEIGHT}px;overflow:hidden}
body{background:#f5efcf url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath d='M24 0H0v24' fill='none' stroke='%23e5daa9'/%3E%3C/svg%3E");color:#1f1d1a;font-family:B}
.sheet{position:absolute;inset:56px 72px;background:#fff;border:2px solid #d9cfbb;border-radius:6px;padding:52px 64px;box-sizing:border-box}
.mark{display:flex;align-items:center;gap:16px;font-family:H;font-weight:800;font-size:40px}
.mark svg{width:52px;height:52px}
h1{font-family:H;font-weight:800;font-size:66px;line-height:1.08;margin:40px 0 0;max-width:820px;letter-spacing:-0.01em}
p{font-size:32px;margin:24px 0 0;color:#57524b}
p b{color:#1f1d1a;font-weight:600}
.url{position:absolute;left:64px;bottom:44px;font-size:26px;color:#1d4e89;font-weight:600}
.stamp{position:absolute;right:60px;top:58px;padding:8px 18px;border:5px solid #b3261e;border-radius:8px;color:#b3261e;font-family:H;font-weight:800;font-size:38px;letter-spacing:0.08em;transform:rotate(-8deg);opacity:0.85}
</style></head><body><div class="sheet">
<div class="mark"><svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="8" fill="#1f1d1a"/><path d="M14 12h10c8 0 13 5 13 12s-5 12-13 12H14z" fill="#f5efcf"/><path d="M20 18h4c4 0 7 2 7 6s-3 6-7 6h-4z" fill="#1f1d1a"/></svg>Desk</div>
<div class="stamp">NO UPLOADS</div>
<h1>Everyday tools that run in your browser</h1>
<p><b>Your files never leave your device.</b> Free PDF, image and text tools, no account.</p>
<div class="url">desk.kalpit.me</div>
</div></body></html>`;
}

const FONT_FILES = {
  heading: 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',
  body: 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2',
  bodyBold: 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2',
};

/** Hash of the drawing (with the font file names), so the unit test can tell when og.png is out of date. */
export function ogHash(): string {
  return createHash('sha256').update(ogHtml({ heading: FONT_FILES.heading, body: FONT_FILES.body, bodyBold: FONT_FILES.bodyBold })).digest('hex').slice(0, 16);
}

async function main() {
  const url = async (f: string) => `data:font/woff2;base64,${(await readFile(join(ROOT, f))).toString('base64')}`;
  const fonts = { heading: await url(FONT_FILES.heading), body: await url(FONT_FILES.body), bodyBold: await url(FONT_FILES.bodyBold) };
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch(process.env.PW_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PW_CHROMIUM_EXECUTABLE } : {});
  const page = await browser.newPage({ viewport: { width: OG_WIDTH, height: OG_HEIGHT }, deviceScaleFactor: 1 });
  await page.setContent(ogHtml(fonts));
  await page.evaluate(() => document.fonts.ready);
  await writeFile(join(ROOT, 'public/og.png'), await page.screenshot({ type: 'png' }));
  await writeFile(join(ROOT, 'scripts/og-image.drawn-from.txt'), `${ogHash()}\n`);
  await browser.close();
  console.log('Drew public/og.png.');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
