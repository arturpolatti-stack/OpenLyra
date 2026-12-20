import type { RuleId } from '@engine/rulesEngine'

/** The 11 checks, in the order the engine runs them. The first one that fires is the one you hear about. */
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

/**
 * Tones from the v9 palette. Risk is a day that needs you, safe is a day
 * that holds or a change that worked, neutral is everything else.
 */
export type Tone = 'risk' | 'safe' | 'neutral'

/** What each check looks for, in plain words, as the Checks screen lists them. */
const LABEL: Record<RuleId, string> = {
  deceptive_safety: 'Looks calm but isn’t',
  meeting_saturation: 'Too many meetings',
  protected_work_collapse: 'Focus time squeezed out',
  stacked_stakes: 'High stakes back to back',
  impossible_transition: 'No time to get there',
  overcommitment: 'More than a day can hold',
  insufficient_recovery: 'No time to recover',
  late_day_spill: 'Work spilling into the evening',
  fragmentation: 'A day broken into pieces',
  false_slack: 'Free time you can’t use',
  bad_week_shape: 'A week with no shape',
}

/** The short reason under a flagged event in the timeline ("Too tight · 11:05"). */
const REASON: Record<RuleId, string> = {
  deceptive_safety: 'No margin',
  protected_work_collapse: 'Focus at risk',
  impossible_transition: 'Too tight',
  meeting_saturation: 'No room left',
  stacked_stakes: 'Stacked',
  insufficient_recovery: 'No break',
  bad_week_shape: 'Heavy',
  overcommitment: 'Over capacity',
  fragmentation: 'Broken up',
  late_day_spill: 'Late',
  false_slack: 'Not really free',
}

export function ruleLabel(ruleId: RuleId): string {
  return LABEL[ruleId]
}

export function ruleReason(ruleId: RuleId): string {
  return REASON[ruleId]
}
