import { defineConfig, devices } from '@playwright/test';

// Tests run against `wrangler dev`, the same Workers Static Assets engine as production,
// so public/_headers (CSP and the other security headers) and the real 404 handling are tested too.
const PORT = 8788;
// Only for sandboxes with a preinstalled Chromium that does not match this Playwright version.
const chromiumPath = process.env.PW_CHROMIUM_EXECUTABLE;
const chromiumLaunch = chromiumPath ? { executablePath: chromiumPath } : {};

const SHARED_PAGES = /(apps|exam-forms|handoff|headers|home|pages|preset|shell-live)\.spec\.ts/;
// What touch or a small screen can break: the tool frame, the home page and the tools with a box to move.
const PHONE = /(shell|home|crop-image|crop-pdf|sign-pdf|preset)\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  ...(process.env.CI ? { workers: 2 } : {}),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  webServer: {
    // Called directly, not through package.json scripts, so editing package.json cannot change what the tests serve.
    command: 'DESK_TEST_TOOLS=1 node scripts/build.ts && npx wrangler dev --port 8788 --ip 127.0.0.1 --local',
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunch } },
    // Firefox and Safari run every tool's own test and the tool frame. The shared pages run in Chromium only.
    { name: 'firefox', testIgnore: SHARED_PAGES, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: SHARED_PAGES, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chromium', testMatch: PHONE, use: { ...devices['Pixel 7'], launchOptions: chromiumLaunch } },
    {
      // A phone-sized memory budget: a smaller JavaScript heap for every page and worker.
      name: 'low-memory',
      grep: /@memory/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { ...chromiumLaunch, args: ['--js-flags=--max-old-space-size=256'] },
      },
    },
  ],
});
