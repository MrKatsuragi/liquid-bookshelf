import globals from 'globals';

export default [
  {
    ignores: ['.next/**', '.vercel/**', 'dist/**', 'node_modules/**'],
  },
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        React: 'readonly',
      },
    },
    rules: {
      'no-undef': 'error',
      // Plain ESLint cannot see <Component /> usage, so capitalized names are skipped.
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z]', argsIgnorePattern: '^[A-Z]', args: 'after-used', ignoreRestSiblings: true, caughtErrors: 'none' }],
    },
  },
];
