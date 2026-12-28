import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'

export default [
  { ignores: ['dist', 'audit', 'backups', 'supabase'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      // The two classic hook rules: call hooks in a fixed order, and list what an effect depends on.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_' }],
    },
  },
  { rules: { 'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^_' }] } },
  {
    files: ['tests/**/*.js', 'scripts/**/*.mjs', '*.config.js', 'case-study/serve.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // The case-study page's one script is a plain browser script, not a module.
    files: ['case-study/theme.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
]
