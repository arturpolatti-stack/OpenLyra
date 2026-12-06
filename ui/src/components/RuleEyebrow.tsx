import type { RuleId, Severity } from '@engine/rulesEngine'
import { ruleLabel, severityTone } from '../lib/rules'
import { weekday } from '../lib/format'

export interface RuleEyebrowProps {
  ruleId: RuleId
  severity: Severity
  /** YYYY-MM-DD. When present, the weekday leads. */
  date?: string
}

/** "THURSDAY · DECEPTIVE SAFETY", in the tone of the severity. */
export function RuleEyebrow({ ruleId, severity, date }: RuleEyebrowProps) {
  const day = date ? weekday(date) : ''
  return (
    <p className="ly-eyebrow" data-tone={severityTone(severity)}>
      <span className="ly-visually-hidden">{severity === 'critical' ? 'Critical: ' : 'Warning: '}</span>
      {day && <>{day} · </>}
      {ruleLabel(ruleId)}
    </p>
  )
}
