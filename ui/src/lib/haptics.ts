/**
 * Haptics on the web are a progressive enhancement: navigator.vibrate exists
 * on Android Chrome, not on iOS Safari. Like the prototype, a buzz only fires
 * after the person has interacted with the page. The iPhone app maps the
 * same intents to UIKit feedback generators.
 */
export type HapticIntent = 'tick' | 'select' | 'confirm'

const PATTERN: Record<HapticIntent, number> = { tick: 6, select: 8, confirm: 12 }

export function haptic(intent: HapticIntent): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
      .userActivation
    if (activation && !activation.hasBeenActive) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    navigator.vibrate(PATTERN[intent])
  } catch {
    /* haptics are optional */
  }
}
