// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')
const prettierConfig = require('eslint-plugin-prettier/recommended')
const reactCompiler = require('eslint-plugin-react-compiler')

module.exports = defineConfig([
  expoConfig,
  reactCompiler.configs.recommended,
  prettierConfig,
  {
    ignores: ['dist/*', '.expo', 'node_modules'],
    rules: {
      'react/no-children-prop': 'off',
      // New in eslint-plugin-react-hooks 7 (Expo SDK 58). Existing code still
      // triggers these, so they are warnings until it is cleaned up.
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
])
