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
    // Against a local copy of production behind Caddy (tests/load in the platform repository): its own
    // certificates, and names such as phronesis.test pointed at this computer, e.g.
    // LIVE_HOST_RULES="MAP phronesis.test 127.0.0.1, MAP api.phronesis.test 127.0.0.1".
    ignoreHTTPSErrors: !!process.env.LIVE_HOST_RULES,
    launchOptions: process.env.LIVE_HOST_RULES
      ? { args: [`--host-resolver-rules=${process.env.LIVE_HOST_RULES}`] }
      : undefined,
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
});
