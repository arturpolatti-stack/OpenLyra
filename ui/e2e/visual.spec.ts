import { expect, test } from '@playwright/test'
import { MODES, open, openBeyond, openTab } from './helpers'

// The header sticks to the top while scrolling; in a screenshot of a tall element
// it would sit over whatever is behind it, so here it stays where it starts.
const UNSTICK = '.pg-bar { position: static !important; }'

for (const mode of MODES) {
  test.describe(`${mode}`, () => {
    test.beforeEach(async ({ page }) => {
      await open(page, mode)
      await page.addStyleTag({ content: UNSTICK })
    })

    test('the bench, on each tab', async ({ page }) => {
      const bench = page.locator('.pg-bench')
      await expect(bench).toHaveScreenshot(`${mode}-today.png`)
      for (const tab of ['Week', 'Availability'] as const) {
        await openTab(page, tab)
        await expect(bench).toHaveScreenshot(`${mode}-${tab.toLowerCase()}.png`)
      }
    })

    test('the bench, on the screens beyond the week', async ({ page }, info) => {
      test.skip(info.project.name === 'phone', 'Covered at desktop width; the screens are the same.')
      const bench = page.locator('.pg-bench')
      await openBeyond(page, 'Earlier weeks')
      await expect(bench).toHaveScreenshot(`${mode}-history.png`)
      await page.getByRole('button', { name: 'Back to Week' }).click()
      await openBeyond(page, 'Trust & autonomy')
      await expect(bench).toHaveScreenshot(`${mode}-trust.png`)
    })

    test('the components and the tokens', async ({ page }, info) => {
      test.skip(info.project.name === 'phone', 'The gallery is the same pieces in one column.')
      await expect(page.locator('#components')).toHaveScreenshot(`${mode}-components.png`)
      await expect(page.locator('#tokens')).toHaveScreenshot(`${mode}-tokens.png`)
    })
  })
}
