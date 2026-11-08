import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const restricted = (patterns) => ['error', { patterns }];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-electron/**',
      '**/coverage/**',
      '**/release/**',
      '**/.vite/**',
      'packages/app/build/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-undef': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/contracts/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        '@rm/core',
        '@rm/core/*',
        '@rm/ai',
        '@rm/ai/*',
        '@rm/research',
        '@rm/research/*',
        '@rm/ui',
        '@rm/ui/*',
        '@rm/app',
        '@rm/app/*',
        'electron',
        'electron/*',
      ]),
    },
  },
  {
    files: ['packages/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        '@rm/ai',
        '@rm/ai/*',
        '@rm/research',
        '@rm/research/*',
        '@rm/ui',
        '@rm/ui/*',
        '@rm/app',
        '@rm/app/*',
        'electron',
        'electron/*',
      ]),
    },
  },
  {
    files: ['packages/ai/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        '@rm/core',
        '@rm/core/*',
        '@rm/research',
        '@rm/research/*',
        '@rm/ui',
        '@rm/ui/*',
        '@rm/app',
        '@rm/app/*',
        'electron',
        'electron/*',
      ]),
    },
  },
  {
    files: ['packages/research/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        '@rm/core',
        '@rm/core/*',
        '@rm/ai',
        '@rm/ai/*',
        '@rm/ui',
        '@rm/ui/*',
        '@rm/app',
        '@rm/app/*',
        'electron',
        'electron/*',
      ]),
    },
  },
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restricted([
        '@rm/core',
        '@rm/core/*',
        '@rm/ai',
        '@rm/ai/*',
        '@rm/research',
        '@rm/research/*',
        '@rm/app',
        '@rm/app/*',
        'electron',
        'electron/*',
      ]),
    },
  },
  prettier,
);
