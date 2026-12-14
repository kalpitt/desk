import { expect, test } from '@playwright/test';
import { allPages, expectClean, watch } from './helpers.ts';

for (const path of allPages()) {
  test(`${path} loads with no other hosts, console errors or CSP violations`, async ({ page }) => {
    const w = await watch(page);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('footer')).toContainText('Built by Kalpit at his desk in Bengaluru');
    await expect(page.locator('footer').getByRole('link', { name: 'Built by Kalpit' })).toHaveAttribute('href', 'https://kalpit.me/systems/');
    await expect(page.locator('footer').getByRole('link', { name: 'More things Kalpit built with AI' })).toHaveAttribute('href', 'https://kalpit.me/#apps');
    await expect(page.locator('footer').getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', /^mailto:tiwari\.kalpit@gmail\.com\?subject=/);
    await page.waitForLoadState('networkidle');
    await expectClean(page, w);
  });
}

test('unknown pages return a real 404 with the desk 404 page', async ({ page }) => {
  const res = await page.goto('/no-such-tool');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('This page is not on the desk');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('tool URLs are flat and slash-less', async ({ request }) => {
  const res = await request.get('/test-echo/', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toBe('/test-echo');
});

test('every page has a unique title, a description and a canonical slash-less URL', async ({ page }) => {
  const titles = new Set<string>();
  for (const path of allPages().filter((p) => p !== '/test-echo' && p !== '/converters')) {
    await page.goto(path);
    const title = await page.title();
    expect(titles.has(title), `duplicate title ${title}`).toBe(false);
    titles.add(title);
    expect(await page.locator('meta[name="description"]').getAttribute('content')).toBeTruthy();
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBe(`https://desk.kalpit.me${path === '/' ? '/' : path}`);
  }
});

test('the licences page links to a licence text for every component', async ({ page, request }) => {
  await page.goto('/licenses');
  const links = await page.locator('table.licences a[href^="/licenses/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const href of links) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
    expect((await res.text()).length, href).toBeGreaterThan(500);
  }
  await expect(page.locator('table.licences')).toContainText('OFL-1.1');
});
