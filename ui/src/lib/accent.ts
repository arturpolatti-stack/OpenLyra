import type { RuleId } from '@engine/rulesEngine'

/**
 * Every rule belongs to one accent family. The family tells the person what
 * kind of risk it is before they read a word.
 *
 * - structure: the day looks fine but its shape will not hold
 * - load: too much is asked of one day
 * - drift: work leaks, fragments or overruns
 */
export type AccentFamily = 'structure' | 'load' | 'drift'

const FAMILY: Record<RuleId, AccentFamily> = {
  deceptive_safety: 'structure',
  protected_work_collapse: 'structure',
  impossible_transition: 'load',
  meeting_saturation: 'load',
  stacked_stakes: 'load',
  insufficient_recovery: 'load',
  bad_week_shape: 'load',
  overcommitment: 'drift',
  fragmentation: 'drift',
  late_day_spill: 'drift',
  false_slack: 'drift',
}

export function accentFamily(ruleId: RuleId): AccentFamily {
  return FAMILY[ruleId]
}

const LABEL: Record<RuleId, string> = {
  deceptive_safety: 'Deceptive safety',
  protected_work_collapse: 'Focus collapse',
  impossible_transition: 'Impossible transition',
  meeting_saturation: 'Meeting saturation',
  stacked_stakes: 'Stacked stakes',
  insufficient_recovery: 'No recovery',
  bad_week_shape: 'Week shape',
  overcommitment: 'Overcommitment',
  fragmentation: 'Fragmentation',
  late_day_spill: 'Late spill',
  false_slack: 'False slack',
}

export function ruleLabel(ruleId: RuleId): string {
  return LABEL[ruleId]
}
