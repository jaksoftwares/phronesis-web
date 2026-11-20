import { defineConfig, devices } from '@playwright/test';

/**
 * Accessibility checks of every design-system story in light and dark themes, against the built
 * catalogue (npm run storybook:build). Unlike jsdom unit tests, this checks colour contrast with real CSS.
 */
export default defineConfig({
  testDir: 'tests/catalogue',
  fullyParallel: true,
  reporter: process.env.CI ? [['github']] : 'list',
  use: { baseURL: 'http://localhost:6007', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'node scripts/serve-static.mjs storybook-static 6007',
    url: 'http://localhost:6007/index.json',
    reuseExistingServer: !process.env.CI,
  },
});
