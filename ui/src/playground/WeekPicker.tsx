export interface WeekChoice {
  id: string
  label: string
  /** What the engine finds in the week, in the Checks screen’s words. */
  fires: string
  tone: 'risk' | 'warn' | 'calm' | 'muted'
}

const TONE_WORD: Record<WeekChoice['tone'], string> = {
  risk: 'critical',
  warn: 'warning',
  calm: 'nothing to raise',
  muted: 'quieted by your answers',
}

/**
 * The sample weeks, each with what the engine finds in it, so picking one is
 * not a guess. The lines are the engine’s own answers, re-read when Lyra learns.
 */
export function WeekPicker({
  weeks,
  value,
  onChange,
}: {
  weeks: WeekChoice[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <fieldset className="pg-weeks">
      <legend className="ly-fn-s">Pick a week</legend>
      <div className="pg-weeks__list">
        {weeks.map(w => (
          <label key={w.id} className="pg-week" data-on={w.id === value || undefined}>
            <input
              type="radio"
              className="ly-visually-hidden"
              name="week"
              value={w.id}
              checked={w.id === value}
              onChange={() => onChange(w.id)}
            />
            <b>{w.label}</b>
            <span className="pg-week__fires">
              <i data-tone={w.tone} aria-hidden="true" />
              {w.fires}
              <span className="ly-visually-hidden">, {TONE_WORD[w.tone]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
