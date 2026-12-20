import { useId, useState } from 'react'
import type { Confidence } from '@engine/rulesEngine'
import { ConfidenceMeter } from '../primitives'
import './WhyList.css'

export interface WhyListProps {
  evidence: string[]
  /** How many facts show before the rest fold away. */
  visible?: number
  /** When given, how sure the engine is sits beside the heading. */
  confidence?: Confidence
  heading?: string
}

/** The facts behind an insight, as the engine stated them. The rest open with a grid-rows accordion. */
export function WhyList({
  evidence,
  visible = 3,
  confidence,
  heading = 'Why Lyra flagged it',
}: WhyListProps) {
  const [open, setOpen] = useState(false)
  const restId = useId()
  const headId = useId()
  const head = evidence.slice(0, visible)
  const rest = evidence.slice(visible)

  return (
    <section className="ly-card ly-why" aria-labelledby={headId}>
      <div className="ly-why__top">
        <h3 className="ly-why__h" id={headId}>
          {heading}
        </h3>
        {confidence && <ConfidenceMeter confidence={confidence} />}
      </div>
      <ul className="ly-dots">
        {head.map(item => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {rest.length > 0 && (
        <>
          <div className="ly-acc" data-open={open || undefined} id={restId}>
            <div>
              <ul className="ly-dots">
                {rest.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            className="ly-why__more"
            aria-expanded={open}
            aria-controls={restId}
            onClick={() => setOpen(o => !o)}
          >
            {open ? 'Show less' : `Show ${rest.length} more`}
          </button>
        </>
      )}
    </section>
  )
}
