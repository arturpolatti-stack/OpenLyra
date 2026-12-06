/**
 * Haptics on the web are a progressive enhancement: navigator.vibrate exists
 * on Android Chrome, not on iOS Safari. The iPhone app maps the same three
 * intents to UIImpactFeedbackGenerator and UINotificationFeedbackGenerator.
 */
export type HapticIntent = 'select' | 'confirm' | 'undo'

const PATTERN: Record<HapticIntent, number | number[]> = {
  select: 8,
  confirm: [12, 40, 18],
  undo: [6, 30, 6],
}

export function haptic(intent: HapticIntent): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  navigator.vibrate(PATTERN[intent])
}
