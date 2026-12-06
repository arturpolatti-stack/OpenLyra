import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/test/**', 'src/index.ts', 'src/types.ts', 'src/copy/types.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 85 },
    },
  },
})
