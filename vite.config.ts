import { defineConfig } from 'vitest/config'

// Library build: the package (index.js) and the MCP server (mcp.js), tinyld left external (it is a dependency).
// Declarations are emitted separately by tsconfig.build.json.
export default defineConfig({
  build: {
    lib: {
      entry: { index: 'src/index.ts', mcp: 'src/mcp/main.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: { external: ['tinyld', /^node:/] },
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
        'src/mcp/main.ts', // stdio wiring, covered by scripts/smoke-mcp.mjs
        'src/types.ts',
        'src/copy/types.ts',
      ],
      reporter: ['text-summary', 'text'],
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 85 },
    },
  },
})
