import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
    },
  },
  {
    files: ['src/domain/**/*.ts'],
    languageOptions: {
      globals: {},
    },
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'fetch',
        'requestAnimationFrame',
        'HTMLCanvasElement',
        'process',
        'Buffer',
        'require',
        'global',
        '__dirname',
        '__filename',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(application|presentation)(/|$)',
              message: 'Domain layer must not import from application or presentation.',
            },
            {
              regex: '^node:',
              message: 'Game code runs in the browser; Node modules are for build tools only.',
            },
            {
              regex: '^preact(/|$)',
              message: 'Domain layer must not import Preact.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/application/**/*.ts'],
    languageOptions: {
      globals: {},
    },
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'fetch',
        'requestAnimationFrame',
        'HTMLCanvasElement',
        'process',
        'Buffer',
        'require',
        'global',
        '__dirname',
        '__filename',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)presentation(/|$)',
              message: 'Application layer must not import from presentation.',
            },
            {
              regex: '^preact(/|$)',
              message: 'Application layer must not import Preact.',
            },
            {
              regex: '^node:',
              message: 'Game code runs in the browser; Node modules are for build tools only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/presentation/**/*.{ts,tsx}', 'src/main.tsx'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-restricted-globals': [
        'error',
        'process',
        'Buffer',
        'require',
        'global',
        '__dirname',
        '__filename',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^node:',
              message: 'Game code runs in the browser; Node modules are for build tools only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/sw/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
      },
    },
    rules: {
      'no-restricted-globals': [
        'error',
        'process',
        'Buffer',
        'require',
        'global',
        '__dirname',
        '__filename',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(domain|application|presentation)(/|$)',
              message: 'The service worker stands alone; it must not import game code.',
            },
            {
              regex: '^node:',
              message: 'Game code runs in the browser; Node modules are for build tools only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['vite.config.ts', 'vitest.config.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
