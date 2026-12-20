import type { RuleId, Severity } from '@engine/rulesEngine'
import { ruleLabel } from '../lib/rules'
import { longDate } from '../lib/format'

export interface DateLineProps {
  /** YYYY-MM-DD */
  date: string
  /** Read to screen readers only: the colour of the screen already says it. */
  severity?: Severity
  /** When given, the check that fired follows the date in plain words. */
  ruleId?: RuleId
  tone?: 'quiet' | 'safe' | 'risk'
}

/** "Thursday, 17 July" above an insight, in sentence case. The rule, when shown, reads as words, not a code. */
export function DateLine({ date, severity, ruleId, tone = 'quiet' }: DateLineProps) {
  return (
    <p className="ly-dateline" data-tone={tone}>
      {severity && (
        <span className="ly-visually-hidden">{severity === 'critical' ? 'Critical: ' : 'Warning: '}</span>
      )}
      {longDate(date)}
      {ruleId && <> · {ruleLabel(ruleId)}</>}
    </p>
  )
}
