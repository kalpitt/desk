// Lighthouse budgets (decision 16c) on sample pages (every page on a release PR, see serve.ts), with Lighthouse's default phone settings.
// performance 95+, accessibility 100, SEO 100, best practices 100, and under 50 KB of JavaScript on first load.
// Changing a budget waits for Kalpit.
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';
import { finish } from './lib.ts';
import { BASE, checkedPaths, serve } from './serve.ts';

const BUDGET = { performance: 0.95, accessibility: 1, seo: 1, 'best-practices': 1 } as const;
const MAX_INITIAL_JS_BYTES = 50 * 1024;
const DEBUG_PORT = 9333;

const stop = await serve();
const browser = await chromium.launch({
  args: [`--remote-debugging-port=${DEBUG_PORT}`],
  ...(process.env.PW_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PW_CHROMIUM_EXECUTABLE } : {}),
});
const problems: string[] = [];
try {
  for (const path of checkedPaths()) {
    const url = `${BASE}${path}`;
    const run = () =>
      lighthouse(url, { port: DEBUG_PORT, output: 'json', logLevel: 'error' }, {
        extends: 'lighthouse:default',
        settings: {
          onlyCategories: Object.keys(BUDGET),
          // The canonical URL points at desk.kalpit.me while the test server is 127.0.0.1.
          skipAudits: ['canonical'],
        },
      });
    let result = await run();
    // A cold browser sometimes fails to record the first trace (NO_NAVSTART). Retry once; a second failure counts.
    if (result?.lhr.runtimeError) result = await run();
    const lhr = result?.lhr;
    if (!lhr) {
      problems.push(`${path}: Lighthouse returned no result`);
      continue;
    }
    if (lhr.runtimeError) problems.push(`${path}: ${lhr.runtimeError.message}`);
    const scores: string[] = [];
    for (const [cat, min] of Object.entries(BUDGET)) {
      const score = lhr.categories[cat]?.score ?? 0;
      scores.push(`${cat} ${Math.round(score * 100)}`);
      if (score < min) {
        const failing = Object.values(lhr.audits)
          .filter((a) => a.score !== null && a.score < 1 && lhr.categories[cat]?.auditRefs.some((r) => r.id === a.id && r.weight > 0))
          .map((a) => a.id);
        problems.push(`${path}: ${cat} is ${Math.round(score * 100)}, needs ${min * 100}. Failing audits: ${failing.join(', ')}`);
      }
    }
    const items = (lhr.audits['network-requests']?.details as { items?: { resourceType?: string; transferSize?: number; url: string }[] })?.items ?? [];
    const js = items.filter((i) => i.resourceType === 'Script').reduce((n, i) => n + (i.transferSize ?? 0), 0);
    scores.push(`JS ${(js / 1024).toFixed(1)} KB`);
    if (js > MAX_INITIAL_JS_BYTES) problems.push(`${path}: ${(js / 1024).toFixed(1)} KB of JavaScript on first load, budget 50 KB`);
    console.log(`${path}: ${scores.join(', ')}`);
  }
} finally {
  await browser.close();
  stop();
}
finish('Lighthouse budgets', problems);
