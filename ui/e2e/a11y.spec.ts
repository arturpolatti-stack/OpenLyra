import { createRequire } from 'node:module'
import { expect, test, type Page } from '@playwright/test'
import type { AxeResults } from 'axe-core'
import { MODES, open, openBeyond, openTab } from './helpers'

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function scan(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE })
  const results = await page.evaluate(
    tags =>
      (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<AxeResults> } }).axe.run(
        document,
        { runOnly: { type: 'tag', values: tags } },
      ),
    WCAG,
  )
  return results.violations.flatMap(v =>
    v.nodes.map(
      n => `${v.id} (${v.impact}): ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim()}`,
    ),
  )
}

for (const mode of MODES) {
  test.describe(`${mode}`, () => {
    test.beforeEach(async ({ page }) => open(page, mode))

    test('every tab passes WCAG 2.2 A and AA', async ({ page }) => {
      expect(await scan(page), 'Today').toEqual([])
      for (const tab of ['Week', 'Availability'] as const) {
        await openTab(page, tab)
        expect(await scan(page), tab).toEqual([])
      }
    })

    test('the screens beyond the week pass WCAG 2.2 A and AA', async ({ page }) => {
      await openBeyond(page, 'Earlier weeks')
      expect(await scan(page), 'Earlier weeks').toEqual([])
      await page.getByRole('button', { name: 'Back to Week' }).click()
      await openBeyond(page, 'Trust & autonomy')
      expect(await scan(page), 'Trust & autonomy').toEqual([])
    })
  })
}
