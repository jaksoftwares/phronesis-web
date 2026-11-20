import type { Decorator, Preview } from '@storybook/nextjs-vite';
import { fontVariables } from '../src/app/fonts';
import { TooltipProvider } from '../src/components/ui/menu';
import '../src/app/globals.css';

/** Applies the brand fonts and the chosen theme (toolbar) to every story. */
const withBrand: Decorator = (Story, context) => {
  const theme = context.globals.theme === 'dark' ? 'dark' : 'light';
  return (
    <div
      data-theme={theme}
      className={`${fontVariables} bg-parchment text-ink font-body min-h-24 p-6`}
    >
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    </div>
  );
};

const preview: Preview = {
  decorators: [withBrand],
  globalTypes: {
    theme: {
      description: 'Colour theme (dark is for signed-in surfaces only)',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light' },
  parameters: {
    // Layout shells use App Router hooks (usePathname, useRouter); Storybook mocks the router.
    nextjs: { appDirectory: true },
    layout: 'fullscreen',
    controls: { expanded: true },
    a11y: {
      // Fail the a11y check (not just warn) so violations are visible in CI runs of the catalogue.
      test: 'error',
      config: {},
      options: {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      },
    },
  },
};

export default preview;
