/**
 * Triage: ranking and suppression of flags.
 */

import type { Flag, RuleId } from './types'

/**
 * Priority order for surfacing insights.
 * Critical beats warning; within same severity, order below is the tie-breaker.
 */
export const RULE_PRIORITY: RuleId[] = [
  'deceptive_safety', // hardest to see, highest value
  'impossible_transition',
  'protected_work_collapse',
  'insufficient_recovery',
  'meeting_saturation',
  'stacked_stakes',
  'bad_week_shape',
  'late_day_spill',
  'overcommitment',
  'false_slack',
  'fragmentation',
]

export function scoreFlag(flag: Flag): number {
  const severityScore = flag.severity === 'critical' ? 1000 : 0
  // A critical double booking is concrete (these two events, this day), so it is ranked
  // just above the generic week-shape warning, which would otherwise hide it.
  const rank =
    flag.kind === 'double_booking' && flag.severity === 'critical'
      ? RULE_PRIORITY.indexOf('bad_week_shape') - 0.5
      : RULE_PRIORITY.indexOf(flag.ruleId)
  const priorityScore = RULE_PRIORITY.length - rank
  return severityScore + priorityScore
}

export function suppressReason(flag: Flag): string | null {
  if (flag.severity === 'critical') return null
  if (flag.confidence === 'low') return 'low_confidence_warning'
  return null
}
