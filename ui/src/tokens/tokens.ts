/**
 * The same tokens as tokens.css, for code that needs numbers
 * (framer-motion transitions, canvas, tests).
 */
export const duration = { fast: 0.15, base: 0.25, slow: 0.4 } as const

export const ease = {
  out: [0, 0, 0.2, 1],
  spring: [0.175, 0.885, 0.32, 1.1],
} as const

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 } as const

/** How long an applied fix stays undoable, in milliseconds. */
export const UNDO_WINDOW_MS = 6000
