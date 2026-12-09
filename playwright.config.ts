import { defineConfig } from '@playwright/test';

/**
 * By default the suite starts its own Worker on a fresh local D1 (the real engine, through Miniflare), so every run
 * begins from the seed. With E2E_BASE_URL set it reads a deployed preview instead and skips the tests tagged @local,
 * which change data or need a known starting state.
 */
const remote = process.env.E2E_BASE_URL;
const port = 8788;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  ...(remote ? { grepInvert: /@local/ } : {}),
  use: { baseURL: remote ?? `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  ...(remote
    ? {}
    : {
        webServer: {
          command: `rm -rf .tmp/e2e && npx wrangler d1 migrations apply planmap --local --persist-to .tmp/e2e && npx wrangler dev --local --persist-to .tmp/e2e --port ${port} --inspector-port 0`,
          url: `http://127.0.0.1:${port}/robots.txt`,
          reuseExistingServer: false,
          timeout: 120_000,
          stdout: 'ignore' as const,
          stderr: 'pipe' as const,
        },
      }),
});
