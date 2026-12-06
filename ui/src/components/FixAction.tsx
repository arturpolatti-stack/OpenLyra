import { useCallback, useEffect, useReducer, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { haptic } from '../lib/haptics'
import { UNDO_WINDOW_MS, duration, ease } from '../tokens/tokens'

export type FixPhase = 'idle' | 'confirming' | 'applied' | 'settled'

type Event = 'review' | 'cancel' | 'confirm' | 'undo' | 'expire'

/**
 * Lyra never changes a calendar on one tap. A fix is reviewed, confirmed,
 * then stays undoable for a few seconds before it settles.
 */
export function fixReducer(phase: FixPhase, event: Event): FixPhase {
  switch (phase) {
    case 'idle': return event === 'review' ? 'confirming' : phase
    case 'confirming':
      if (event === 'confirm') return 'applied'
      if (event === 'cancel') return 'idle'
      return phase
    case 'applied':
      if (event === 'undo') return 'idle'
      if (event === 'expire') return 'settled'
      return phase
    case 'settled': return phase
  }
}

export interface FixActionProps {
  fix: string
  onApply?: () => void
  onUndo?: () => void
  /** Start in a given phase. Used by the states gallery. */
  initialPhase?: FixPhase
  undoWindowMs?: number
}

const ANNOUNCE: Record<FixPhase, string> = {
  idle: '',
  confirming: 'Review the change before it is made.',
  applied: 'Change made. You can undo it for a few seconds.',
  settled: 'Change kept.',
}

const swap = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out } },
  exit: { opacity: 0, y: -6, transition: { duration: duration.fast, ease: ease.out } },
}

export function FixAction({ fix, onApply, onUndo, initialPhase = 'idle', undoWindowMs = UNDO_WINDOW_MS }: FixActionProps) {
  const [phase, dispatch] = useReducer(fixReducer, initialPhase)
  const interacted = useRef(false)

  const send = (event: Event) => {
    interacted.current = true
    dispatch(event)
  }

  useEffect(() => {
    if (phase !== 'applied') return
    const t = window.setTimeout(() => dispatch('expire'), undoWindowMs)
    return () => window.clearTimeout(t)
  }, [phase, undoWindowMs])

  // Keep focus where the hand is. The next action mounts only after the
  // previous one has animated out, so focus it when it mounts, and only
  // after the person has acted (never on page load).
  const focusNext = useCallback((el: HTMLButtonElement | null) => {
    if (el && interacted.current) el.focus()
  }, [])

  return (
    <div className="ly-fix" data-phase={phase}>
      <p className="ly-eyebrow">One fix</p>
      <p className="ly-fix__text">{fix}</p>

      <div className="ly-fix__actions">
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'idle' && (
            <motion.div key="idle" className="ly-row" {...swap}>
              <button type="button" className="ly-button ly-button--primary" onClick={() => { haptic('select'); send('review') }}>
                Review fix
              </button>
            </motion.div>
          )}

          {phase === 'confirming' && (
            <motion.div key="confirming" className="ly-row" {...swap}>
              <button
                ref={focusNext}
                type="button"
                className="ly-button ly-button--primary"
                onClick={() => { haptic('confirm'); send('confirm'); onApply?.() }}
              >
                Confirm change
              </button>
              <button type="button" className="ly-button ly-button--quiet" onClick={() => send('cancel')}>
                Not now
              </button>
            </motion.div>
          )}

          {phase === 'applied' && (
            <motion.div key="applied" className="ly-fix__applied" {...swap}>
              <div className="ly-row">
                <span className="ly-fix__done"><Check /> Done</span>
                <button
                  ref={focusNext}
                  type="button"
                  className="ly-button ly-button--quiet"
                  onClick={() => { haptic('undo'); send('undo'); onUndo?.() }}
                >
                  Undo
                </button>
              </div>
              <motion.span
                className="ly-fix__timer"
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: undoWindowMs / 1000, ease: 'linear' }}
              />
            </motion.div>
          )}

          {phase === 'settled' && (
            <motion.p key="settled" className="ly-fix__done" {...swap}>
              <Check /> Kept. Your calendar is updated.
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <p className="ly-visually-hidden" aria-live="polite">{ANNOUNCE[phase]}</p>
    </div>
  )
}

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
