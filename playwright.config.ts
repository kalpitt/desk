import { defineConfig, devices } from '@playwright/test';

// Tests run against `wrangler dev`, the same Workers Static Assets engine as production,
// so public/_headers (CSP and the other security headers) and the real 404 handling are tested too.
const PORT = 8788;
// Only for sandboxes with a preinstalled Chromium that does not match this Playwright version.
const chromiumPath = process.env.PW_CHROMIUM_EXECUTABLE;
const chromiumLaunch = chromiumPath ? { executablePath: chromiumPath } : {};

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
    command: 'npm run build:test && npm run serve',
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunch } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], launchOptions: chromiumLaunch } },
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
