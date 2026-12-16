import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3317);

/**
 * Smoke tests against the production build (next build && next start). Core-journey E2E tests run
 * against staging before each release (target architecture §7).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/icon.png`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { API_ORIGIN: 'http://localhost:5145', SITE_ORIGIN: `http://localhost:${port}` },
  },
});
