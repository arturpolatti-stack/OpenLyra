/**
 * Calibration from the person's own feedback on insights.
 *
 * The thresholds in thresholds.ts are population defaults. A person who keeps
 * telling Lyra "this is not a problem for me" about one kind of insight is
 * telling it that the default is wrong for them. Calibration listens:
 *
 *  - Each answer is stored with its time. Only the last CALIBRATION_WINDOW_DAYS count,
 *    so a changed job or a new team can change the answer back.
 *  - A rule is quieted once "not useful" outnumbers "useful" by QUIET_AFTER.
 *  - Quieting only ever silences warnings. A critical flag is never calibrated
 *    away: a week that breaks is not a matter of taste.
 *
 * Everything stays in the local store. Nothing is uploaded.
 */

import { getStorage } from './storage'
import { RULE_PRIORITY } from './triage'
import type { RuleId } from './types'

const FEEDBACK_KEY = 'lyra_insight_feedback'
const MAX_ENTRIES = 200
const DAY_MS = 86_400_000

export const CALIBRATION_WINDOW_DAYS = 90
/** How far "not useful" must lead "useful" before a rule's warnings go quiet. */
export const QUIET_AFTER = 3

export type InsightVerdict = 'useful' | 'not_useful'

interface FeedbackEntry {
  ts: number
  ruleId: RuleId
  verdict: InsightVerdict
}

const isRuleId = (v: unknown): v is RuleId => typeof v === 'string' && (RULE_PRIORITY as string[]).includes(v)
const isVerdict = (v: unknown): v is InsightVerdict => v === 'useful' || v === 'not_useful'

/** Stored JSON is untrusted: keep only well-formed entries. */
function loadFeedback(): FeedbackEntry[] {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(FEEDBACK_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e): e is FeedbackEntry =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as FeedbackEntry).ts === 'number' &&
        isRuleId((e as FeedbackEntry).ruleId) &&
        isVerdict((e as FeedbackEntry).verdict),
    )
  } catch {
    return []
  }
}

/** Records the person's answer to "was this insight useful?". Ignored for an unknown rule. */
export function recordInsightFeedback(
  ruleId: RuleId,
  verdict: InsightVerdict,
  now: number = Date.now(),
): void {
  if (!isRuleId(ruleId) || !isVerdict(verdict)) return
  try {
    const entries = [...loadFeedback(), { ts: now, ruleId, verdict }]
    getStorage().setItem(FEEDBACK_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)))
  } catch {
    /* storage unavailable: the answer is simply not remembered */
  }
}

/** Rules whose warnings this person has told Lyra to keep quiet about. */
export function getQuietedRules(now: number = Date.now()): Set<RuleId> {
  const since = now - CALIBRATION_WINDOW_DAYS * DAY_MS
  const balance = new Map<RuleId, number>()
  for (const { ts, ruleId, verdict } of loadFeedback()) {
    if (ts < since) continue
    balance.set(ruleId, (balance.get(ruleId) ?? 0) + (verdict === 'not_useful' ? 1 : -1))
  }
  return new Set([...balance].filter(([, b]) => b >= QUIET_AFTER).map(([id]) => id))
}

/** Forgets every answer; the engine goes back to the default thresholds. */
export function resetCalibration(): void {
  try {
    getStorage().removeItem(FEEDBACK_KEY)
  } catch {
    /* silent */
  }
}
