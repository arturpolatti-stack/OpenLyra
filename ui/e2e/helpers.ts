import type { Page } from '@playwright/test'

export type Mode = 'paper' | 'night'
export const MODES: Mode[] = ['paper', 'night']

/** Opens the playground in one appearance and waits until nothing is still moving or loading. */
export async function open(page: Page, mode: Mode) {
  await page.goto(mode === 'night' ? '/?mode=night' : '/')
  await page.waitForFunction(m => document.documentElement.dataset.mode === m, mode)
  await settle(page)
}

/**
 * Waits for the fonts and for the animations about to end. Loops (spinners) and
 * long timers (the undo countdown runs for minutes) are left as they are: the
 * screenshots freeze them anyway.
 */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    const ending = document.getAnimations().filter(a => {
      const t = a.effect?.getComputedTiming()
      if (!t || t.endTime === Infinity) return false
      return Number(t.endTime) - Number(t.localTime ?? 0) < 3000
    })
    await Promise.all(ending.map(a => a.finished.catch(() => undefined)))
  })
}

/** The phone's own tab bar (the gallery shows a second one). */
export const tabs = (page: Page) => page.getByRole('navigation', { name: 'Lyra' }).first()

export async function openTab(page: Page, name: 'Today' | 'Week' | 'Availability') {
  await tabs(page).getByRole('button', { name }).click()
  await settle(page)
}

/** Week tab, then one of the rows under "Beyond this week". */
export async function openBeyond(page: Page, name: 'Earlier weeks' | 'Trust & autonomy') {
  await openTab(page, 'Week')
  await page
    .locator('.pg-navrows')
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
  await settle(page)
}
