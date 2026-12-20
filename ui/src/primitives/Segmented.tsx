import { useId, type CSSProperties } from 'react'
import { haptic } from '../lib/haptics'
import './Segmented.css'

export interface SegmentedProps<T extends string> {
  label: string
  options: Array<{ value: T; label: string; count?: number }>
  value: T
  onChange: (value: T) => void
}

/** A segmented control on native radios: the pill slides on a spring, arrows move between segments. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const name = useId()
  const at = Math.max(
    0,
    options.findIndex(o => o.value === value),
  )
  return (
    <div
      className="ly-seg"
      role="radiogroup"
      aria-label={label}
      style={{ '--n': options.length, '--x': at } as CSSProperties}
    >
      <i className="ly-seg__pill" aria-hidden="true" />
      {options.map(o => (
        <label key={o.value} data-on={o.value === value || undefined}>
          <input
            type="radio"
            className="ly-visually-hidden"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => {
              haptic('tick')
              onChange(o.value)
            }}
          />
          {o.label}
          {o.count !== undefined && <span className="ly-seg__ct"> {o.count}</span>}
        </label>
      ))}
    </div>
  )
}
