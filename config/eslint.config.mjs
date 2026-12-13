import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'build/**',
      'deploy/android/**/build/**',
      'deploy/android/.gradle*/**',
      'deploy/android/app/src/main/assets/**',
      'node_modules/**',
      '**/.venv/**',
      '**/.runtime/**',
      'private/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: hooks.configs.recommended.rules,
  },
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Use a typed platform preference or profile API.' },
        { name: 'sessionStorage', message: 'Keep guest and household storage scopes in platform.' },
        { name: 'Audio', message: 'Use the shared audio player to handle interruptions.' },
      ],
      'no-restricted-properties': [
        'error',
        ...['localStorage', 'sessionStorage', 'Audio'].flatMap((property) =>
          ['window', 'globalThis'].map((object) => ({
            object,
            property,
            message: 'Use a platform adapter.',
          })),
        ),
      ],
    },
  },
  {
    files: ['src/platform/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/app/**', 'react', 'react/*', 'react-dom', 'react-dom/*'],
              message: 'Keep shared contracts in domain.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/app/**',
                '**/platform/**',
                'react',
                'react/*',
                'react-dom',
                'react-dom/*',
              ],
              message: 'Keep domain independent of UI and platform.',
            },
          ],
        },
      ],
    },
  },
);
