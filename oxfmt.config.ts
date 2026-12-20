import { defineConfig } from 'oxfmt'

export default defineConfig({
  semi: false,
  singleQuote: true,
  printWidth: 100,
  trailingComma: 'none',
  arrowParens: 'avoid',
  sortImports: { newlinesBetween: false, partitionByNewline: true, partitionByComment: true },
  ignorePatterns: [
    // Managed by Weblate
    'src/locales/**',
    // Auto-generated
    'components.d.ts',
    'CHANGELOG.md',
    'pnpm-lock.yaml',
    // Test inputs kept byte-for-byte (CRLF, comments, trailing commas)
    'src/**/__tests__/fixtures/**',
    // Linted by markdownlint, with its own conventions
    'docs/**',
    '**/*.md'
  ],
  overrides: [
    {
      // Keeps the one-attribute-per-line template style eslint-plugin-vue used to enforce
      files: ['**/*.vue'],
      options: {
        singleAttributePerLine: true,
        htmlWhitespaceSensitivity: 'strict'
      }
    }
  ]
})
