import { analyzeWeek } from '../rulesEngine'
import type { CalendarEvent, RuleId } from '../types'
import { DATES, WEEKS, type Day, type WeekCase } from './weeks'

const EVENT_RE = /^(\d{2}:\d{2})-(\d{2}:\d{2}) (.+?)(?: \((\d+)\))?(?: \{(.+)\})?$/

export function toEvents(week: WeekCase): CalendarEvent[] {
  const events: CalendarEvent[] = []
  for (const [day, lines] of Object.entries(week.days) as Array<[Day, readonly string[]]>) {
    lines.forEach((line, i) => {
      const m = EVENT_RE.exec(line)
      if (!m) throw new Error(`${week.id}: cannot read event "${line}"`)
      const [, startTime, endTime, title, attendees, location] = m
      events.push({
        id: `${week.id}-${day}-${i}`,
        title,
        date: DATES[day],
        startTime,
        endTime,
        location: location ?? null,
        attendees: Array.from({ length: Number(attendees ?? 0) }, (_, n) => `p${n}@example.com`),
        isAllDay: startTime === '00:00' && endTime === '24:00',
      })
    })
  }
  return events
}

export type Verdict = 'correct' | 'false_alarm' | 'missed' | 'wrong_rule' | 'wrong_day'

export interface WeekOutcome {
  week: WeekCase
  verdict: Verdict
  spoke: boolean
  rule: RuleId | null
  date: string | null
  confidence: string | null
}

const dayOf = (date: string): Day | null =>
  (Object.entries(DATES).find(([, d]) => d === date)?.[0] as Day) ?? null

export function judgeWeek(week: WeekCase): WeekOutcome {
  const { insight } = analyzeWeek(toEvents(week))
  const spoke = insight.isAllClear !== true
  const base = {
    week,
    spoke,
    rule: spoke ? insight.ruleId : null,
    date: spoke ? insight.affectedDate : null,
    confidence: spoke ? insight.confidence : null,
  }
  const want = week.expected
  if (!want.speak) return { ...base, verdict: spoke ? 'false_alarm' : 'correct' }
  if (!spoke) return { ...base, verdict: 'missed' }
  if (!want.rules.includes(insight.ruleId)) return { ...base, verdict: 'wrong_rule' }
  if (want.day && dayOf(insight.affectedDate) !== want.day) return { ...base, verdict: 'wrong_day' }
  return { ...base, verdict: 'correct' }
}

export interface WeekReport {
  total: number
  counts: Record<Verdict, number>
  /** Of the weeks where speaking was right, how many were also headlined correctly. */
  headlineAccuracy: number
  /** Speak-or-stay-silent decision alone, ignoring what was said. */
  decisionAccuracy: number
  outcomes: WeekOutcome[]
}

export function evaluateWeeks(weeks: readonly WeekCase[] = WEEKS): WeekReport {
  const outcomes = weeks.map(judgeWeek)
  const counts: Record<Verdict, number> = {
    correct: 0,
    false_alarm: 0,
    missed: 0,
    wrong_rule: 0,
    wrong_day: 0,
  }
  for (const o of outcomes) counts[o.verdict]++
  const shouldSpeak = outcomes.filter(o => o.week.expected.speak)
  const decided = outcomes.filter(o => o.spoke === o.week.expected.speak).length
  return {
    total: outcomes.length,
    counts,
    headlineAccuracy:
      shouldSpeak.filter(o => o.verdict === 'correct').length / Math.max(shouldSpeak.length, 1),
    decisionAccuracy: decided / Math.max(outcomes.length, 1),
    outcomes,
  }
}

// ── Baselines: what a simple rule would score on the speak/silent decision ──

function minutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Speaks when any day has more than 6 hours booked, more than 5 events, or an overlap. */
export function naiveLoadSpeaks(week: WeekCase): boolean {
  const byDay = new Map<string, CalendarEvent[]>()
  for (const e of toEvents(week).filter(e => !e.isAllDay))
    byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])
  for (const list of byDay.values()) {
    const sorted = [...list].sort((a, b) => minutes(a.startTime) - minutes(b.startTime))
    const total = sorted.reduce((s, e) => s + minutes(e.endTime) - minutes(e.startTime), 0)
    const overlaps = sorted.some((e, i) => i > 0 && minutes(e.startTime) < minutes(sorted[i - 1].endTime))
    if (total > 360 || sorted.length > 5 || overlaps) return true
  }
  return false
}

export function baselineDecisionAccuracy(
  speaks: (w: WeekCase) => boolean,
  weeks: readonly WeekCase[] = WEEKS,
): number {
  return weeks.filter(w => speaks(w) === w.expected.speak).length / weeks.length
}
