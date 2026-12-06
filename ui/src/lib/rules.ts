import type { RuleId, Severity } from '@engine/rulesEngine'

export const RULES: RuleId[] = [
  'deceptive_safety',
  'meeting_saturation',
  'protected_work_collapse',
  'stacked_stakes',
  'impossible_transition',
  'overcommitment',
  'insufficient_recovery',
  'late_day_spill',
  'fragmentation',
  'false_slack',
  'bad_week_shape',
]

/** Tones from the v7 palette. Warn is a day at risk; err is reserved for failures. */
export type Tone = 'icy' | 'warn' | 'ok' | 'err'

export function severityTone(severity: Severity): Tone {
  return severity === 'critical' ? 'warn' : 'icy'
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

/** The short chip on a flagged event, in the prototype's voice ("No prep"). */
const CHIP: Record<RuleId, string> = {
  deceptive_safety: 'No margin',
  protected_work_collapse: 'At risk',
  impossible_transition: 'Too tight',
  meeting_saturation: 'No room',
  stacked_stakes: 'Stacked',
  insufficient_recovery: 'No break',
  bad_week_shape: 'Heavy',
  overcommitment: 'Over',
  fragmentation: 'Fragmented',
  late_day_spill: 'Late',
  false_slack: 'Not free',
}

export function ruleLabel(ruleId: RuleId): string {
  return LABEL[ruleId]
}

export function ruleChip(ruleId: RuleId): string {
  return CHIP[ruleId]
}
