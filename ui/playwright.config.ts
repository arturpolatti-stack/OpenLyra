import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

/**
 * Browser tests for the playground: what it looks like (screenshots) and how it
 * reads to assistive technology (axe). They run against the production build,
 * served by `vite preview`, in Chromium at a desktop and a phone width.
 *
 * Screenshots are compared with the ones committed in e2e/, which are made on
 * Linux, as CI runs. Text is rasterised with e2e/fonts.conf instead of the
 * machine's own font setup, so two Linux machines render it alike. On another
 * system, update them in a Linux container or take them from a CI run's
 * artifacts.
 */
const FONTS = fileURLToPath(new URL('./e2e/fonts.conf', import.meta.url))

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    browserName: 'chromium',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
    launchOptions: {
      env: { ...process.env, FONTCONFIG_FILE: FONTS },
      args: ['--font-render-hinting=none', '--disable-lcd-text'],
    },
    trace: 'on-first-retry',
  },
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.005 },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1400 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
