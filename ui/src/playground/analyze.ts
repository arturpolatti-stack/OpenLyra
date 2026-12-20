import { analyzeWeek, type CalendarEvent, type WeekAnalysis } from '@engine/rulesEngine'
import { createMemoryStorage, setStorage, type KeyValueStore } from '@engine/storage'
import { getQuietedRules, recordInsightFeedback, type InsightVerdict } from '@engine/calibration'
import type { RuleId } from '@engine/rulesEngine'
import { answerClassQuestion, skipClassQuestion, type ClassQuestion } from '@engine/classQuestions'
import type { EventClass } from '@engine/types'
import { compareSlots, type Impact, type Slot, type WhatIfRules } from '@engine/whatIf'
import { describeComparison, type ComparisonText } from '@engine/whatIfText'
import { suggestSlots } from '@engine/suggestSlots'
import { weekdayShort } from '../lib/format'
import { isQuietWeek } from '../lib/quiet'
import { ruleLabel } from '../lib/rules'
import type { WeekChoice } from './WeekPicker'
import type { SampleWeek } from './weeks'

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

/** What the person said about a title Lyra asked about: a class, or `null` for "None of these". */
export interface ClassAnswer {
  question: ClassQuestion
  cls: EventClass | null
}

/** Puts the answers into the engine's current store, in the order they were given. */
function replayClassAnswers(answers: readonly ClassAnswer[]): void {
  for (const a of answers) {
    if (a.cls) answerClassQuestion(a.question, a.cls)
    else skipClassQuestion(a.question)
  }
}

/**
 * Runs `fn` against a fresh in-memory store that has the class answers given so far, so the
 * questions and the analysis both read what the person said. Nothing is written to the browser.
 */
export function withClassAnswers<T>(answers: readonly ClassAnswer[], fn: () => T): T {
  setStorage(createMemoryStorage())
  replayClassAnswers(answers)
  return fn()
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
  classAnswers: readonly ClassAnswer[] = [],
): CalibratedWeek {
  setStorage(createMemoryStorage())
  replayClassAnswers(classAnswers)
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

/**
 * Times that fit a meeting of `durationMin` on the given days, best first, as the comparison the
 * Availability tab shows. A fresh in-memory store again: nothing learned, nothing written.
 */
export function suggestFresh(
  events: CalendarEvent[],
  dates: string[],
  durationMin = 30,
): SlotComparisonResult | undefined {
  setStorage(createMemoryStorage())
  // Three days to choose from reads better than three slots on one morning:
  // keep the engine's best slot on each day, in the engine's order.
  const picks = suggestSlots(events, { dates, durationMin, max: 20 })
  const seen = new Set<string>()
  const spread = picks.filter(p => !seen.has(p.slot.date) && seen.add(p.slot.date)).slice(0, 3)
  if (spread.length === 0) return undefined
  return compareKeeping(
    events,
    spread.map(p => p.slot),
  )
}

/** Every check that fired somewhere in the week, on a day or across it. */
export function firedRules(analysis: WeekAnalysis): Set<RuleId> {
  return new Set<RuleId>([
    ...analysis.days.flatMap(d => d.flags.map(f => f.ruleId)),
    ...analysis.flags.map(f => f.ruleId),
  ])
}

/**
 * Every sample week with what the engine finds in it, for the picker. The open
 * week shows its live analysis; the others are re-read with the answers so far,
 * so a check quieted on one week reads as quieted on the rest.
 */
export function weekChoices(
  weeks: readonly SampleWeek[],
  open: { id: string; analysis: WeekAnalysis },
  feedback: readonly FeedbackEntry[],
  fresh: ReadonlyMap<string, WeekAnalysis>,
  quieted: readonly RuleId[],
): WeekChoice[] {
  return weeks.map(w => {
    const a = w.id === open.id ? open.analysis : analyzeCalibrated(w.events, feedback, []).analysis
    const before = fresh.get(w.id)!
    if (isQuietWeek(a) && !isQuietWeek(before) && quieted.includes(before.insight.ruleId))
      return {
        id: w.id,
        label: w.label,
        fires: `You quieted ${ruleLabel(before.insight.ruleId).toLowerCase()}`,
        tone: 'muted',
      }
    if (isQuietWeek(a)) return { id: w.id, label: w.label, fires: 'Nothing fires', tone: 'calm' }
    return {
      id: w.id,
      label: w.label,
      fires: `${ruleLabel(a.insight.ruleId)} · ${weekdayShort(a.insight.affectedDate)}`,
      tone: a.insight.severity === 'critical' ? 'risk' : 'warn',
    }
  })
}
