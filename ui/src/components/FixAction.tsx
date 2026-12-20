import { useCallback, useEffect, useReducer, useRef, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button } from './Button'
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
  /** Rows the review shows before anything changes: what moves, from where, to where. */
  details?: Array<[string, string]>
  /** The calendar the change is read back from, as in "Checked in Google Calendar". */
  calendar?: string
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
  details,
  calendar = 'your calendar',
  onApply,
  onUndo,
  initialPhase = 'idle',
  undoWindowMs = UNDO_WINDOW_MS,
}: FixActionProps) {
  const [phase, dispatch] = useReducer(fixReducer, initialPhase)
  const interacted = useRef(false)
  // Slow motion stretches the window; reduced motion must never shorten it.
  const windowMs = undoWindowMs * Math.max(1, motionScale())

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
            <div className="ly-card ly-fix__card">
              <p className="ly-fn-s ly-c2">What Lyra would change</p>
              <p className="ly-sub-s">{fix}</p>
              <p className="ly-fn ly-c3">One change. Nothing else moves without you.</p>
            </div>
            <Button
              block
              onClick={() => {
                haptic('select')
                send('review')
              }}
            >
              Review change
            </Button>
          </motion.div>
        )}

        {phase === 'confirming' && (
          <motion.div key="confirming" className="ly-sheet" {...swap}>
            <i className="ly-sheet__grab" aria-hidden="true" />
            <p className="ly-fn-s ly-c3">One change to your calendar</p>
            <p className="ly-sheet-title">{fix}</p>
            {details && details.length > 0 && (
              <dl className="ly-card ly-rows" data-sunk>
                {details.map(([k, v]) => (
                  <div key={k} className="ly-row">
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="ly-assure">
              <Lock />
              <span>
                Lyra changes only this in {calendar}, and guests get the usual update. You can undo it right
                after.
              </span>
            </p>
            <div className="ly-stack ly-stack--tight">
              <Button
                ref={focusNext}
                block
                onClick={() => {
                  haptic('confirm')
                  send('confirm')
                  onApply?.()
                }}
              >
                Confirm change
              </Button>
              <Button kind="text" block onClick={() => send('cancel')}>
                Cancel
              </Button>
            </div>
          </motion.div>
        )}

        {(phase === 'applied' || phase === 'settled') && (
          <motion.div key="done" className="ly-stack" {...swap}>
            <p className="ly-okline">
              <DoneMark />
              <span>Checked in {calendar}</span>
            </p>
            <p className="ly-sub-s">{fix}</p>
            <p className="ly-fn ly-c2">
              {phase === 'applied'
                ? 'Guests got the usual update.'
                : 'Change kept. It stays in your history, with what it did.'}
            </p>
          </motion.div>
        )}

        {phase === 'reverted' && (
          <motion.div key="reverted" className="ly-stack" {...swap}>
            <div className="ly-card ly-fix__card">
              <p className="ly-fn-s ly-c2">Undone</p>
              <p className="ly-sub-s">Back as it was.</p>
              <p className="ly-fn ly-c2">Nothing changed in your calendar. The risk is still there.</p>
            </div>
            <Button
              ref={focusNext}
              kind="secondary"
              block
              onClick={() => {
                haptic('select')
                send('review')
              }}
            >
              Review the change again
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
              transition: { type: 'spring', stiffness: 380, damping: 24 },
            }}
            exit={{ y: '120%', opacity: 0, transition: { duration: duration.base, ease: ease.inout } }}
          >
            <p>Change made</p>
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

export function Lock() {
  return (
    <svg className="ly-lock" viewBox="0 0 10 13" aria-hidden="true">
      <path d="M2.5 5.2V3.4C2.5.2 7.5.2 7.5 3.4v1.8" />
      <rect y="5.5" width="10" height="7.5" rx="2" />
    </svg>
  )
}
