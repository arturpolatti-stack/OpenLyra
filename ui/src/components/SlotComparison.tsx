import type { ReactNode } from 'react'
import type { ComparisonText, ImpactText } from '@engine/whatIfText'
import { Chip } from './Chip'
import type { Tone } from '../lib/rules'

export interface SlotComparisonProps {
  comparison: ComparisonText
  /** Whatever the host wants under a slot (buttons, a note); `index` is the slot's place in the ranking. */
  renderActions?: (index: number) => ReactNode
}

const TONE: Record<ImpactText['verdict'], Tone> = { clean: 'ok', costly: 'icy', blocked: 'warn' }

/**
 * Candidate times side by side, best first, each with what it would do to the day.
 * It only shows what the engine said: nothing here books or moves anything.
 */
export function SlotComparison({ comparison, renderActions }: SlotComparisonProps) {
  return (
    <div className="ly-slots">
      <p className="ly-slots__summary" role="status">
        {comparison.summary}
      </p>
      <ol className="ly-slots__list">
        {comparison.slots.map((slot, i) => (
          <li key={`${slot.slot}-${i}`} className="ly-card ly-slot" data-verdict={slot.verdict}>
            <div className="ly-slot__top">
              <span className="ly-slot__time">{slot.slot}</span>
              <Chip tone={TONE[slot.verdict]}>{slot.status}</Chip>
            </div>
            <p className="ly-slot__headline">{slot.headline}</p>
            {slot.reasons.length > 0 && (
              <ul className="ly-slot__reasons">
                {slot.reasons.map(r => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {slot.clears.length > 0 && (
              <ul className="ly-slot__clears">
                {slot.clears.map(r => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {renderActions?.(i)}
          </li>
        ))}
      </ol>
    </div>
  )
}
