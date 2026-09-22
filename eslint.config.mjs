import gts from 'gts';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'versions/**', 'promos/**'] },
  ...gts,
  {
    rules: {
      // `x != null` is the deliberate "null or undefined" check used throughout; comparing with !== would
      // let undefined through. Every other loose comparison is still an error.
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      // a leading _ marks a parameter kept only to hold a position in a shared signature
      'no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
  {
    // the extension itself: ES modules running in the browser, plus the extension APIs
    files: ['extension/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        chrome: 'readonly',
        browser: 'readonly',
      },
    },
  },
  {
    // build tooling runs in node
    files: ['*.js', '*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.node,
    },
  },
];
