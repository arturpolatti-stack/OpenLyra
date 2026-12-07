/**
 * Flag construction: each rule declares how confident it can be.
 */

import type { Confidence, Flag, RuleId } from './types'

const RULE_CONFIDENCE: Record<RuleId, Confidence> = {
  overcommitment: 'high',
  fragmentation: 'medium',
  insufficient_recovery: 'high',
  impossible_transition: 'high',
  meeting_saturation: 'high',
  late_day_spill: 'high',
  stacked_stakes: 'medium',
  false_slack: 'medium',
  protected_work_collapse: 'low',
  deceptive_safety: 'low', // raised to 'medium' by the rule when inference confirms the focus block
  bad_week_shape: 'medium',
}

export function makeFlag(
  flag: Omit<Flag, 'confidence' | 'evidence'>,
  evidence: string[],
  confidence: Confidence = RULE_CONFIDENCE[flag.ruleId],
): Flag {
  return { ...flag, confidence, evidence }
}
