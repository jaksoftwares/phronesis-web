import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Release hygiene (implementation plan §3.5): no debugging output or browser dialogs in shipped code.
      'no-console': 'error',
      'no-alert': 'error',
      'no-debugger': 'error',
      'no-restricted-globals': [
        'error',
        { name: 'confirm', message: 'Use <ConfirmDialog> from components/ui/dialog.' },
        { name: 'alert', message: 'Use toast or <Alert> from the design system.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: 'Use the generated API client (useApi) instead.' },
            {
              name: 'framer-motion',
              message: 'Use CSS transitions with the motion tokens (brand §7).',
            },
          ],
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },
  {
    // Components use design tokens (bg-crimson, text-ink-2…), never raw colours (brand §11).
    files: ['src/components/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}', 'src/app/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b/]',
          message:
            'Use a design token class (e.g. text-crimson, bg-parchment) instead of a hex colour.',
        },
        {
          selector: 'TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b/]',
          message:
            'Use a design token class (e.g. text-crimson, bg-parchment) instead of a hex colour.',
        },
      ],
    },
  },
  {
    // Data access goes through the generated client and query hooks, not ad-hoc fetch calls in features.
    files: ['src/features/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Use useApi() (generated, typed client) instead of fetch.' },
        { name: 'confirm', message: 'Use <ConfirmDialog> from components/ui/dialog.' },
        { name: 'alert', message: 'Use toast or <Alert> from the design system.' },
      ],
    },
  },
  {
    files: [
      'scripts/**/*.mjs',
      'tests/**/*.{ts,tsx}',
      '**/*.test.{ts,tsx}',
      '**/*.stories.{ts,tsx}',
      '.storybook/**',
    ],
    rules: { 'no-console': 'off', 'no-restricted-syntax': 'off' },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'src/lib/api/schema.d.ts',
    'storybook-static/**',
    'playwright-report/**',
    'test-results/**',
    // Legacy code is reference only and never built (see legacy/README.md).
    'legacy/**',
    // Local tooling worktrees (not part of this repository).
    '.kilo/**',
  ]),
]);

export default eslintConfig;
