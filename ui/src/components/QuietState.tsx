import { useEffect, useState } from 'react'
import { Button } from './Button'
import { RULES } from '../lib/rules'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import { motionScale } from '../tokens/tokens'

export interface QuietStateProps {
  day?: string
}

/**
 * Saying nothing is a feature. When no risk survives triage, Lyra says so,
 * and can show the eleven checks it ran, ticking in one by one.
 */
export function QuietState({ day = 'This week' }: QuietStateProps) {
  const [open, setOpen] = useState(false)
  const [ticked, setTicked] = useState(0)

  useEffect(() => {
    if (!open) return
    setTicked(0)
    const step = 70 * motionScale()
    let n = 0
    let timer = 0
    const next = () => {
      n += 1
      setTicked(n)
      if (n < RULES.length) timer = window.setTimeout(next, step)
      else haptic('confirm')
    }
    timer = window.setTimeout(next, 400 * motionScale())
    return () => window.clearTimeout(timer)
  }, [open])

  return (
    <section className="ly-quiet" aria-label="Quiet week">
      <p className="ly-eyebrow" data-tone="ok" {...stagger(0)}>
        {day} · All clear
      </p>
      <h2 className="ly-hero" {...stagger(1)}>
        Nothing to fix. Go live it.
      </h2>
      <p className="ly-lead" {...stagger(2)}>
        Lyra ran all 11 structural rules. No risks. Silence is the feature: you will hear from it only when it
        matters.
      </p>
      {open ? (
        <ol className="ly-card ly-checks" aria-label="The 11 checks">
          {RULES.map((r, i) => (
            <li key={r} data-done={i < ticked || undefined}>
              <span className="ly-data ly-dim">{String(i + 1).padStart(2, '0')}</span>
              <span className="ly-data">{r}</span>
              <span className="ly-mark" aria-hidden="true">
                <Check />
              </span>
              <span className="ly-visually-hidden">{i < ticked ? 'passed' : 'pending'}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div {...stagger(3)}>
          <Button kind="ghost" arrow onClick={() => setOpen(true)}>
            Show the 11 checks
          </Button>
        </div>
      )}
      <p className="ly-logic" {...stagger(4)}>
        11 rules · 0 flags
      </p>
    </section>
  )
}

function Check() {
  return (
    <svg viewBox="0 0 24 24">
      <path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}
