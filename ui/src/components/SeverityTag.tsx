import type { RuleId, Severity } from '@engine/rulesEngine'
import { accentFamily, ruleLabel } from '../lib/accent'
import { weekday } from '../lib/format'

export interface SeverityTagProps {
  ruleId: RuleId
  severity: Severity
  /** YYYY-MM-DD. When present, the weekday leads the tag. */
  date?: string
}

/** Mono tag that names the day and the risk. Colour comes from the rule family. */
export function SeverityTag({ ruleId, severity, date }: SeverityTagProps) {
  const day = date ? weekday(date) : ''
  return (
    <span className="ly-tag" data-family={accentFamily(ruleId)} data-severity={severity}>
      <span className="ly-tag__dot" aria-hidden="true" />
      <span className="ly-visually-hidden">{severity === 'critical' ? 'Critical: ' : 'Warning: '}</span>
      {day && <>{day.toUpperCase()} · </>}
      {ruleLabel(ruleId).toUpperCase()}
    </span>
  )
}
