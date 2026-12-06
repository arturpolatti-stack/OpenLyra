/**
 * The same motion tokens as tokens.css, for framer-motion and timers.
 * Durations are in seconds; scale them with motionScale().
 */
export const duration = { fast: 0.12, base: 0.24, slow: 0.42, hero: 0.72 } as const

export const ease = {
  out: [0.2, 0.8, 0.2, 1],
  emph: [0.05, 0.7, 0.1, 1],
  inout: [0.65, 0, 0.35, 1],
} as const

/** How long an applied fix stays undoable, in milliseconds. */
export const UNDO_WINDOW_MS = 6000

/** Reads --ms from the document, so JS timing follows slow motion and reduced motion. */
export function motionScale(): number {
  if (typeof document === 'undefined') return 1
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ms'))
  return Number.isFinite(v) && v > 0 ? v : 1
}
