// The link-preview picture (public/og.png) that chat apps and social sites show for a shared Desk link.
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { renderDocument } from '../../src/site/layout.ts';
import { html } from '../../src/site/html.ts';
import { OG_HEIGHT, OG_WIDTH, ogHash } from '../../scripts/og-image.ts';

describe('link preview picture', () => {
  it('is a 1200 x 630 PNG, small enough for WhatsApp, and drawn from the current drawing', async () => {
    const png = await readFile(new URL('../../public/og.png', import.meta.url));
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBe(OG_WIDTH);
    expect(png.readUInt32BE(20)).toBe(OG_HEIGHT);
    // WhatsApp skips preview pictures over about 300 KB.
    expect(png.byteLength).toBeLessThan(300_000);
    const drawnFrom = (await readFile(new URL('../../scripts/og-image.drawn-from.txt', import.meta.url), 'utf8')).trim();
    expect(drawnFrom, 'public/og.png is out of date: run node scripts/og-image.ts').toBe(ogHash());
  });

  it('every page names it, with its size, and asks for the large card', () => {
    const page = renderDocument({ path: '/merge-pdf', title: 'Merge PDF | Desk', description: 'd', body: html``, assets: { css: '/a.css', fonts: [] } });
    expect(page).toContain('<meta property="og:image" content="https://desk.kalpit.me/og.png">');
    expect(page).toContain('<meta property="og:image:width" content="1200">');
    expect(page).toContain('<meta property="og:image:height" content="630">');
    expect(page).toContain('<meta name="twitter:card" content="summary_large_image">');
  });
});
