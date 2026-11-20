import type { StorybookConfig } from '@storybook/nextjs-vite';

/**
 * Component catalogue for the design system (P1.6.7). Built and run separately from the app
 * (`npm run storybook`), never deployed with it. Every story is checked by the accessibility addon.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: { name: '@storybook/nextjs-vite', options: {} },
  staticDirs: ['../public'],
  core: { disableTelemetry: true },
};

export default config;
