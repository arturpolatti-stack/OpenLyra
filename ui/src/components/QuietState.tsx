import { useEffect, useState, type CSSProperties } from 'react'
import { Button } from '../primitives'
import { RULES, ruleLabel } from '../lib/rules'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import { motionScale } from '../tokens/tokens'
import './QuietState.css'

export interface QuietStateProps {
  /** A day ("Friday") when one day is quiet; leave it out for the whole week. */
  day?: string
  /** Start with the checks open, as the Checks screen does. */
  open?: boolean
}

/**
 * Saying nothing is a feature. When no risk survives triage, Lyra says so,
 * and can show the eleven checks it ran, in the order it runs them, each one
 * ticking in.
 */
export function QuietState({ day, open: startOpen = false }: QuietStateProps) {
  const [open, setOpen] = useState(startOpen)
  const [ticked, setTicked] = useState(0)

  // The checks only ever open, never close, so the count starts at 0 and only climbs.
  useEffect(() => {
    if (!open) return
    const step = 90 * motionScale()
    let n = 0
    let timer = 0
    const next = () => {
      n += 1
      setTicked(n)
      if (n < RULES.length) timer = window.setTimeout(next, step)
      else haptic('confirm')
    }
    timer = window.setTimeout(next, 420 * motionScale())
    return () => window.clearTimeout(timer)
  }, [open])

  return (
    <section className="ly-quiet" aria-label={day ? `${day}: all clear` : 'Quiet week'}>
      <p className="ly-dateline" data-tone="safe" {...stagger(0)}>
        {day ? `${day} · all clear` : 'This week · all clear'}
      </p>
      <h2 className="ly-title" {...stagger(1)}>
        {day ? `${day} passed every check.` : 'Nothing needs you this week.'}
      </h2>
      <p className="ly-callout" {...stagger(2)}>
        Lyra checks these in order, and the first one that fires is the one you hear about. None fired, so it
        stays quiet until one does.
      </p>
      {open ? (
        <ol className="ly-card ly-checks" aria-label={`The ${RULES.length} checks`}>
          {RULES.map((r, i) => (
            <li key={r} data-done={i < ticked || undefined} style={{ '--k': i } as CSSProperties}>
              <span className="ly-checks__n">{String(i + 1).padStart(2, '0')}</span>
              <span className="ly-checks__l">{ruleLabel(r)}</span>
              <span className="ly-checks__ck" aria-hidden="true">
                <svg viewBox="0 0 10.5 8.5">
                  <path d="M1 4.5l3 3L9.5 1" />
                </svg>
              </span>
              <span className="ly-visually-hidden">{i < ticked ? 'passed' : 'pending'}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div {...stagger(3)}>
          <Button kind="secondary" block onClick={() => setOpen(true)}>
            Show the {RULES.length} checks
          </Button>
        </div>
      )}
    </section>
  )
}
