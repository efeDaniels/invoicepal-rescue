import { defineConfig } from 'vitest/config'

// Integration tests share one local database, so files run one at a time.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
})
