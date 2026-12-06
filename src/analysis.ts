/**
 * Core week analysis: pre-scan → immovability → inference → rules → triage.
 */

import type { CalendarEvent, DayAnalysis, Flag, Insight, WeekAnalysis } from './types'
import type { WeekPreScan } from './calendarPreScan'
import type { Copy } from './copy'
import type { RuleContext } from './rules'
import { enrichEvents } from './eventInference'
import { recordSightings, isImmovable } from './meetingImmovability'
import { DAY_RULES, checkBadWeekShape } from './rules'
import { scoreFlag, suppressReason } from './triage'
import { validateAndRefineInsight } from './insights'
import { timedEvents, durationMinutes } from './time'
import { isWorkEvent, isMeeting } from './eventPredicates'
import { THRESHOLDS } from './thresholds'

export function runCore(
  rawEvents: CalendarEvent[],
  preScan: WeekPreScan,
  recordPatterns: boolean,
  copy: Copy,
): { analysis: WeekAnalysis; usedFallback: boolean } {
  const ctx: RuleContext = { copy }
  const preScanById = new Map(preScan.events.map(e => [e.eventId, e]))

  // Attach normalized titles so the inference layer works in English
  const normalizedEvents = rawEvents.map(e => ({
    ...e,
    normalizedTitle: preScanById.get(e.id)?.normalizedTitle ?? e.title,
  }))

  // ── Step 2: Record immovability sightings & build immovable ID set ────────
  // Sightings are skipped for hypothetical runs (pending-invite simulation)
  // so unaccepted invites never pollute the learning store.
  const today = rawEvents[0]?.date ?? new Date().toISOString().split('T')[0]
  if (recordPatterns) recordSightings(rawEvents, today)

  const immovableEventIds = new Set(
    rawEvents.filter(e => isImmovable(e)).map(e => e.id),
  )

  // ── Step 3: Enrich events with inferred nature ────────────────────────────
  const events = enrichEvents(normalizedEvents) as CalendarEvent[]

  // Group events by date
  const byDate = new Map<string, CalendarEvent[]>()
  for (const e of events) {
    if (!byDate.has(e.date)) byDate.set(e.date, [])
    byDate.get(e.date)!.push(e)
  }

  const days: DayAnalysis[] = []

  for (const [date, dayEvents] of [...byDate.entries()].sort()) {
    const flags: Flag[] = []

    for (const rule of DAY_RULES) {
      const flag = rule(dayEvents, date, ctx)
      if (flag) flags.push(flag)
    }

    const totalWorkMinutes = timedEvents(dayEvents)
      .filter(isWorkEvent)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    const totalMeetingMinutes = timedEvents(dayEvents)
      .filter(isMeeting)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    const isHeavy =
      flags.some(f => f.ruleId === 'overcommitment' || f.ruleId === 'meeting_saturation') ||
      totalWorkMinutes > THRESHOLDS.heavyDayWorkMin

    days.push({ date, events: dayEvents, flags, totalWorkMinutes, totalMeetingMinutes, isHeavy })
  }

  // Week-level rule
  const weekFlags: Flag[] = []
  const weekShapeFlag = checkBadWeekShape(days, ctx)
  if (weekShapeFlag) weekFlags.push(weekShapeFlag)

  // Triage: collect all flags, pick the highest priority
  const allFlags: Array<{ flag: Flag; date: string }> = [
    ...days.flatMap(d => d.flags.map(f => ({ flag: f, date: d.date }))),
    ...weekFlags.map(f => ({ flag: f, date: days[0]?.date ?? '' })),
  ]

  allFlags.sort((a, b) => scoreFlag(b.flag) - scoreFlag(a.flag))

  // ── Step 4: Redundancy validation ─────────────────────────────────────────
  // Second reasoning pass: before delivering the insight, confirm the fix
  // is actionable. If all affected events are immovable, rewrite the fix
  // to work around the constraint rather than suggesting the impossible.
  const fallbackInsight: Insight = {
    ruleId: 'overcommitment',
    severity: 'warning',
    confidence: 'high',
    headline: copy.allClear.headline,
    body: copy.allClear.body,
    evidence: [copy.allClear.evidence],
    fix: copy.allClear.fix,
    affectedDate: days[0]?.date ?? '',
    affectedEventIds: [],
  }

  // ── Suppression: remove low-confidence warnings before selecting primary ──
  const surfaceableFlags = allFlags.filter(({ flag }) => !suppressReason(flag))

  const eventsById = new Map(events.map(e => [e.id, e]))

  const insight = validateAndRefineInsight(surfaceableFlags, immovableEventIds, fallbackInsight, eventsById, copy)

  // Secondary insight: next-ranked flag that is distinct from the primary rule
  const secondaryCandidate = surfaceableFlags.find(({ flag }) => flag.ruleId !== insight.ruleId)
  const secondaryInsight = secondaryCandidate
    ? validateAndRefineInsight(
        surfaceableFlags.filter(f => f.flag.ruleId !== insight.ruleId),
        immovableEventIds,
        fallbackInsight,
        eventsById,
        copy,
      )
    : undefined

  return {
    analysis: {
      days,
      flags: weekFlags,
      insight,
      secondaryInsight,
      preScan,
      immovableIds: [...immovableEventIds],
    },
    usedFallback: surfaceableFlags.length === 0,
  }
}
