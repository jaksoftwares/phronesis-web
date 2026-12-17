import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end journeys against a running stack (web + API + email catcher), not route handlers.
 * Used for the phase exit checks locally and against staging before a release. See tests/live/README.md.
 */
export default defineConfig({
  testDir: 'tests/live',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 5 * 60_000,
  reporter: 'list',
  use: {
    baseURL: process.env.LIVE_WEB_URL ?? 'http://localhost:3318',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
});
