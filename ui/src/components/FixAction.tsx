import { useCallback, useEffect, useReducer, useRef, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button } from './Button'
import { Chip } from './Chip'
import { DoneMark } from './DoneMark'
import { haptic } from '../lib/haptics'
import { UNDO_WINDOW_MS, duration, ease, motionScale } from '../tokens/tokens'

export type FixPhase = 'idle' | 'confirming' | 'applied' | 'settled' | 'reverted'
type FixEvent = 'review' | 'cancel' | 'confirm' | 'undo' | 'expire'

/**
 * Lyra never changes a calendar on one tap. A fix is reviewed, confirmed,
 * then stays undoable until the toast runs out.
 */
export function fixReducer(phase: FixPhase, event: FixEvent): FixPhase {
  switch (phase) {
    case 'idle':
    case 'reverted':
      return event === 'review' ? 'confirming' : phase
    case 'confirming':
      if (event === 'confirm') return 'applied'
      if (event === 'cancel') return 'idle'
      return phase
    case 'applied':
      if (event === 'undo') return 'reverted'
      if (event === 'expire') return 'settled'
      return phase
    case 'settled':
      return phase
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
  applied: 'Fix applied. You can undo it for a few seconds.',
  settled: 'Fix kept.',
  reverted: 'Undone. Your calendar is as it was.',
}

// Phase swaps use the prototype's curves: emphasised in, in-out out.
const swap = {
  initial: { opacity: 0, y: 14, filter: 'blur(4px)' },
  animate: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: duration.slow, ease: ease.emph },
  },
  exit: { opacity: 0, y: -8, transition: { duration: duration.base, ease: ease.inout } },
}

export function FixAction({
  fix,
  onApply,
  onUndo,
  initialPhase = 'idle',
  undoWindowMs = UNDO_WINDOW_MS,
}: FixActionProps) {
  const [phase, dispatch] = useReducer(fixReducer, initialPhase)
  const interacted = useRef(false)
  const windowMs = undoWindowMs * motionScale()

  const send = (event: FixEvent) => {
    interacted.current = true
    dispatch(event)
  }

  useEffect(() => {
    if (phase !== 'applied') return
    const t = window.setTimeout(() => dispatch('expire'), windowMs)
    return () => window.clearTimeout(t)
  }, [phase, windowMs])

  // The next action mounts only after the previous one has animated out, so
  // focus it on mount, and only after the person has acted.
  const focusNext = useCallback((el: HTMLButtonElement | null) => {
    if (el && interacted.current) el.focus()
  }, [])

  return (
    <div className="ly-fix" data-phase={phase}>
      <AnimatePresence mode="wait" initial={false}>
        {phase === 'idle' && (
          <motion.div key="idle" className="ly-stack" {...swap}>
            <div className="ly-card">
              <p className="ly-eyebrow" data-tone="muted">
                One fix
              </p>
              <p className="ly-strong">{fix}</p>
            </div>
            <Button
              arrow
              onClick={() => {
                haptic('select')
                send('review')
              }}
            >
              Apply this fix
            </Button>
            <p className="ly-logic">One change · nothing else moves</p>
          </motion.div>
        )}

        {phase === 'confirming' && (
          <motion.div key="confirming" className="ly-stack" {...swap}>
            <div className="ly-row is-sel">
              <span className="ly-radio" aria-hidden="true" />
              <span className="ly-row__grow">
                {fix}
                <Chip>Recommended</Chip>
              </span>
            </div>
            <Button
              ref={focusNext}
              arrow
              onClick={() => {
                haptic('confirm')
                send('confirm')
                onApply?.()
              }}
            >
              Confirm fix
            </Button>
            <Button kind="ghost" onClick={() => send('cancel')}>
              Not now
            </Button>
          </motion.div>
        )}

        {(phase === 'applied' || phase === 'settled') && (
          <motion.div key="done" className="ly-stack" {...swap}>
            <div className="ly-card ly-done">
              <DoneMark />
              <div>
                <p className="ly-eyebrow" data-tone="ok">
                  Done
                </p>
                <p className="ly-body">{fix}</p>
              </div>
            </div>
            {phase === 'settled' && <p className="ly-logic">Logged · signal recorded</p>}
          </motion.div>
        )}

        {phase === 'reverted' && (
          <motion.div key="reverted" className="ly-stack" {...swap}>
            <div className="ly-card" data-line>
              <p className="ly-eyebrow" data-tone="icy">
                Undone
              </p>
              <p className="ly-strong">Back as it was.</p>
              <p className="ly-body">Nothing changed in your calendar. The risk is still open.</p>
            </div>
            <Button
              ref={focusNext}
              arrow
              onClick={() => {
                haptic('select')
                send('review')
              }}
            >
              Choose this fix again
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {phase === 'applied' && (
          <motion.div
            key="toast"
            className="ly-toast"
            style={{ '--toast-d': `${windowMs}ms` } as CSSProperties}
            initial={{ y: '140%', scale: 0.96, opacity: 0 }}
            animate={{
              y: 0,
              scale: 1,
              opacity: 1,
              transition: { type: 'spring', stiffness: 380, damping: 22 },
            }}
            exit={{ y: '120%', opacity: 0, transition: { duration: duration.base, ease: ease.inout } }}
          >
            <p>Fix applied</p>
            <button
              ref={focusNext}
              type="button"
              onClick={() => {
                haptic('tick')
                send('undo')
                onUndo?.()
              }}
            >
              Undo
            </button>
            <i className="ly-toast__count" aria-hidden="true" />
          </motion.div>
        )}
      </AnimatePresence>

      <p className="ly-visually-hidden" aria-live="polite">
        {ANNOUNCE[phase]}
      </p>
    </div>
  )
}
