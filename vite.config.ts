import { defineConfig } from 'vitest/config'

// Library build: one ESM file, tinyld left external (it is a dependency).
// Declarations are emitted separately by tsconfig.build.json.
export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.js' },
    rollupOptions: { external: ['tinyld'] },
    target: 'es2022',
    sourcemap: true,
    emptyOutDir: true,
  },
  test: {
    environment: 'node',
    // ui/ has its own config and runs with npm run test:ui.
    include: ['src/**/*.test.ts'],
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/test/**',
        'src/eval/**',
        'src/index.ts',
        'src/types.ts',
        'src/copy/types.ts',
      ],
      reporter: ['text-summary', 'text'],
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 85 },
    },
  },
})
