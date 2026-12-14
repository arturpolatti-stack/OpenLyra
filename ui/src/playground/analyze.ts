import { analyzeWeek, type CalendarEvent, type WeekAnalysis } from '@engine/rulesEngine'
import { createMemoryStorage, setStorage, type KeyValueStore } from '@engine/storage'
import { getQuietedRules, recordInsightFeedback, type InsightVerdict } from '@engine/calibration'
import type { RuleId } from '@engine/rulesEngine'
import { compareSlots, type Impact, type Slot, type WhatIfRules } from '@engine/whatIf'
import { describeComparison, type ComparisonText } from '@engine/whatIfText'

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

export type SlotInput = Slot

export interface SlotComparisonResult {
  comparison: ComparisonText
  /** The same slots as full results, best first, in the order of `comparison.slots`: what a decision is recorded from. */
  impacts: Impact[]
  /** Rows left out because their end is not after their start. */
  skipped: number
}

/**
 * Compares the slots against the engine's current store: the person's stored rules
 * and decisions. The caller decides which store that is (see `withStore`).
 */
export function compareKeeping(
  events: CalendarEvent[],
  slots: readonly Slot[],
  rules: Partial<WhatIfRules> = {},
): SlotComparisonResult {
  const valid = slots.filter(s => s.date && s.startTime && s.endTime && s.endTime > s.startTime)
  const comparison = compareSlots(events, valid, { rules })
  return {
    comparison: describeComparison(comparison),
    impacts: comparison.ranked,
    skipped: slots.length - valid.length,
  }
}

/**
 * Same rule as analyzeFresh: a fresh in-memory store, so the comparison reads nothing the page has
 * learned and writes nothing anywhere.
 */
export function compareFresh(
  events: CalendarEvent[],
  slots: readonly Slot[],
  rules: Partial<WhatIfRules> = {},
): SlotComparisonResult {
  setStorage(createMemoryStorage())
  return compareKeeping(events, slots, rules)
}

/**
 * Runs `fn` against one in-memory store. The panel keeps its own, so what the person decides in it
 * survives while the rest of the page swaps the engine's store for each of its own runs. Nothing is
 * written to the browser or sent anywhere.
 */
export function withStore<T>(store: KeyValueStore, fn: () => T): T {
  setStorage(store)
  return fn()
}
