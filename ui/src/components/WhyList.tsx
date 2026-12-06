import { useId, useState } from 'react'

export interface WhyListProps {
  evidence: string[]
  /** How many facts show before the rest fold away. */
  visible?: number
}

/** The facts behind an insight, as a receipt. The rest open with a grid-rows accordion. */
export function WhyList({ evidence, visible = 3 }: WhyListProps) {
  const [open, setOpen] = useState(false)
  const restId = useId()
  const head = evidence.slice(0, visible)
  const rest = evidence.slice(visible)

  return (
    <div className="ly-card ly-receipt">
      <h3 className="ly-receipt__h">Why</h3>
      <ul>
        {head.map(item => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {rest.length > 0 && (
        <>
          <div className="ly-acc" data-open={open || undefined} id={restId}>
            <div>
              <ul>
                {rest.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            className="ly-btn ly-btn--link ly-receipt__more"
            aria-expanded={open}
            aria-controls={restId}
            onClick={() => setOpen(o => !o)}
          >
            {open ? 'Show less' : `Show ${rest.length} more`}
          </button>
        </>
      )}
    </div>
  )
}
