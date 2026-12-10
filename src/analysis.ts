/**
 * Core week analysis: pre-scan → immovability → inference → rules → triage.
 */

import type { CalendarEvent, DayAnalysis, Flag, Insight, WeekAnalysis, WeekPreScan } from './types'
import type { Copy } from './copy'
import type { RuleContext } from './rules'
import { enrichEvents } from './eventInference'
import { recordSightings, createImmovabilityAssessor } from './meetingImmovability'
import { DAY_RULES, checkBadWeekShape } from './rules'
import { scoreFlag, suppressReason } from './triage'
import { getQuietedRules } from './calibration'
import { validateAndRefineInsight } from './insights'
import { timedEvents, durationMinutes } from './time'
import { isWorkEvent, isMeeting } from './eventPredicates'
import { THRESHOLDS } from './thresholds'

interface RankedFlag {
  flag: Flag
  date: string
}

function groupByDate(events: CalendarEvent[]): Array<[string, CalendarEvent[]]> {
  const byDate = new Map<string, CalendarEvent[]>()
  for (const e of events) {
    const bucket = byDate.get(e.date)
    if (bucket) bucket.push(e)
    else byDate.set(e.date, [e])
  }
  return [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
}

function sumMinutes(events: CalendarEvent[], keep: (e: CalendarEvent) => boolean): number {
  return timedEvents(events)
    .filter(keep)
    .reduce((sum, e) => sum + durationMinutes(e), 0)
}

function analyzeDay(date: string, events: CalendarEvent[], ctx: RuleContext): DayAnalysis {
  const flags = DAY_RULES.flatMap(rule => rule(events, date, ctx) ?? [])
  const totalWorkMinutes = sumMinutes(events, isWorkEvent)
  const totalMeetingMinutes = sumMinutes(events, isMeeting)
  // Heavy means a lot of work, not a conflict: double booking is reported as overcommitment
  // but says nothing about how loaded the day is, so it must not make a week look collapsed.
  const isHeavy =
    flags.some(f => f.ruleId === 'meeting_saturation') || totalWorkMinutes > THRESHOLDS.heavyDayWorkMin
  return { date, events, flags, totalWorkMinutes, totalMeetingMinutes, isHeavy }
}

/** Every flag of the week, best first. Week-level flags are dated to the first day. */
function rankFlags(days: DayAnalysis[], weekFlags: Flag[]): RankedFlag[] {
  const weekDate = days[0]?.date ?? ''
  return [
    ...days.flatMap(d => d.flags.map(flag => ({ flag, date: d.date }))),
    ...weekFlags.map(flag => ({ flag, date: weekDate })),
  ].sort((a, b) => scoreFlag(b.flag) - scoreFlag(a.flag))
}

function allClearInsight(copy: Copy, date: string): Insight {
  return {
    ruleId: 'overcommitment',
    severity: 'warning',
    confidence: 'high',
    headline: copy.allClear.headline,
    body: copy.allClear.body,
    evidence: [copy.allClear.evidence],
    fix: copy.allClear.fix,
    affectedDate: date,
    affectedEventIds: [],
    isAllClear: true,
  }
}

export function runCore(
  rawEvents: CalendarEvent[],
  preScan: WeekPreScan,
  recordPatterns: boolean,
  copy: Copy,
): WeekAnalysis {
  const ctx: RuleContext = { copy }
  const preScanById = new Map(preScan.events.map(e => [e.eventId, e]))

  // Attach normalized titles so the inference layer works in English
  const normalizedEvents = rawEvents.map(e => ({
    ...e,
    normalizedTitle: preScanById.get(e.id)?.normalizedTitle ?? e.title,
  }))

  // Sightings are skipped for hypothetical runs (pending-invite simulation)
  // so unaccepted invites never pollute the learning store.
  if (recordPatterns && rawEvents.length > 0) {
    // Earliest date, so the result does not depend on the order events arrive in.
    const sightingDate = rawEvents.reduce((min, e) => (e.date < min ? e.date : min), rawEvents[0].date)
    recordSightings(rawEvents, sightingDate)
  }

  // Learned records are read once, after the sightings above are stored.
  const immovability = createImmovabilityAssessor()
  const immovableEventIds = new Set(rawEvents.filter(e => immovability.isImmovable(e)).map(e => e.id))

  const events = enrichEvents(normalizedEvents)
  const days = groupByDate(events).map(([date, dayEvents]) => analyzeDay(date, dayEvents, ctx))

  const weekShapeFlag = checkBadWeekShape(days, ctx)
  const weekFlags = weekShapeFlag ? [weekShapeFlag] : []

  // Triage: drop low-confidence warnings and the warnings this person has quieted
  // (a critical is never quieted), then pick the highest priority.
  const quieted = getQuietedRules()
  const surfaceable = rankFlags(days, weekFlags).filter(
    ({ flag }) => !suppressReason(flag) && !(flag.severity === 'warning' && quieted.has(flag.ruleId)),
  )
  const allClear = allClearInsight(copy, days[0]?.date ?? '')
  const eventsById = new Map(events.map(e => [e.id, e]))
  const refine = (flags: RankedFlag[]) =>
    validateAndRefineInsight(flags, immovableEventIds, allClear, eventsById, copy, immovability.assess)

  const insight = refine(surfaceable)

  // Secondary insight: the best flag from a different rule than the primary.
  const others = surfaceable.filter(f => f.flag.ruleId !== insight.ruleId)
  const secondaryInsight = others.length > 0 ? refine(others) : undefined

  return {
    days,
    flags: weekFlags,
    insight,
    secondaryInsight,
    preScan,
    immovableIds: [...immovableEventIds],
  }
}
