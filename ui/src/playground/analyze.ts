import { analyzeWeek, type CalendarEvent, type WeekAnalysis } from '@engine/rulesEngine'
import { createMemoryStorage, setStorage } from '@engine/storage'
import { getQuietedRules, recordInsightFeedback, type InsightVerdict } from '@engine/calibration'
import type { RuleId } from '@engine/rulesEngine'

/**
 * The engine learns from what it sees (immovable meetings, corrections).
 * The playground gives each run a fresh in-memory store, so every sample week
 * gives the same answer as the golden tests and nothing is written to the
 * browser.
 */
export function analyzeFresh(events: CalendarEvent[]): WeekAnalysis {
  setStorage(createMemoryStorage())
  return analyzeWeek(events)
}

export interface FeedbackEntry {
  ruleId: RuleId
  verdict: InsightVerdict
}

export interface CalibratedWeek {
  analysis: WeekAnalysis
  /** Rules whose warnings this person's answers have quieted. */
  quieted: RuleId[]
}

/**
 * Same as analyzeFresh, after replaying the answers given so far. The answers
 * live in the page's state and go into a fresh in-memory store each run, so
 * Reset really forgets and nothing is written to the browser or sent anywhere.
 */
export function analyzeCalibrated(
  events: CalendarEvent[],
  feedback: readonly FeedbackEntry[],
): CalibratedWeek {
  setStorage(createMemoryStorage())
  for (const f of feedback) recordInsightFeedback(f.ruleId, f.verdict)
  return { analysis: analyzeWeek(events), quieted: [...getQuietedRules()] }
}
