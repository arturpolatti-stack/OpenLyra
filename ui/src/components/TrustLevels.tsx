import { useId, type CSSProperties } from 'react'
import { Lock } from './FixAction'
import { haptic } from '../lib/haptics'

export type TrustLevel = 'suggest' | 'tap' | 'auto'

export interface TrustLevelsProps {
  value: TrustLevel
  onChange: (level: TrustLevel) => void
  /** Changes this person has accepted so far. Moving on its own unlocks at `unlockAt`. */
  accepted: number
  unlockAt?: number
}

const LEVELS: Array<{ id: TrustLevel; label: string; sub: string }> = [
  { id: 'suggest', label: 'Suggest only', sub: 'Lyra flags and proposes. Nothing moves.' },
  {
    id: 'tap',
    label: 'Move with one tap',
    sub: 'You confirm each change, and Lyra tells you what can be reversed.',
  },
  {
    id: 'auto',
    label: 'Move on its own',
    sub: 'Lyra moves small changes and tells you after. Each one can be undone.',
  },
]

/**
 * How much Lyra may do without asking. The first two are a choice; the third
 * is earned by being right, one accepted change at a time, and can be taken
 * back at any moment.
 */
export function TrustLevels({ value, onChange, accepted, unlockAt = 10 }: TrustLevelsProps) {
  const name = useId()
  const earned = Math.min(accepted, unlockAt)
  const unlocked = accepted >= unlockAt

  return (
    <div className="ly-card ly-opts" role="radiogroup" aria-label="How much Lyra can do">
      {LEVELS.map(l => {
        const locked = l.id === 'auto' && !unlocked
        return (
          <label
            key={l.id}
            className="ly-opt"
            data-locked={locked || undefined}
            data-sel={l.id === value || undefined}
          >
            <input
              type="radio"
              className="ly-visually-hidden"
              name={name}
              value={l.id}
              checked={l.id === value}
              disabled={locked}
              onChange={() => {
                haptic('select')
                onChange(l.id)
              }}
            />
            <span className="ly-opt__w">
              <b>{l.label}</b>
              <span className="ly-opt__s">
                {locked ? `Unlocks after ${unlockAt} accepted moves.` : l.sub}
              </span>
              {locked && (
                <span className="ly-steps" role="img" aria-label={`${earned} of ${unlockAt}`}>
                  {Array.from({ length: unlockAt }, (_, k) => (
                    <i key={k} data-on={k < earned || undefined} style={{ '--k': k } as CSSProperties} />
                  ))}
                  <em aria-hidden="true">
                    {earned} of {unlockAt}
                  </em>
                </span>
              )}
            </span>
            {locked ? (
              <span className="ly-opt__lock">
                <Lock />
              </span>
            ) : (
              <Radio />
            )}
          </label>
        )
      })}
    </div>
  )
}

/** The selection mark in every choice list: a ring that fills and ticks. */
export function Radio() {
  return (
    <i className="ly-radio" aria-hidden="true">
      <svg viewBox="-1 -1 12 9.5">
        <path d="M0 4l3.5 3.5L10 0" />
      </svg>
    </i>
  )
}
