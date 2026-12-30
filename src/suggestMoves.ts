/**
 * "Which one change would fix this?"
 *
 * Takes the week's headline and tries to move each event behind it to each time it could go. Every
 * move is checked by analysing the whole week again, as if it had been made. Only a move that clears
 * or softens the headline, creates no other alert, overlaps nothing and breaks none of the person's
 * rules is suggested. An empty list is a valid answer: no single move helps, and saying so beats
 * suggesting one that does not.
 *
 * Read-only: it moves nothing and teaches the engine nothing.
 */

import type { CalendarEvent, Insight, RuleId, WeekAnalysis } from './types'
import { gapBetween, durationMinutes, timedEvents, toMinutes } from './time'
import { DEPARTURE_KEYWORDS } from './keywords'
import { hasWholeWord } from './textMatch'
import { THRESHOLDS } from './thresholds'
import { isFreeBlock, isPersonalCommitment, isRestEvent, isWorkEvent } from './eventPredicates'
import {
  analyze,
  dayImpact,
  diffFlags,
  focusRuleCovers,
  measureRules,
  prepare,
  surfaced,
  type FlagChange,
  type WhatIfOptions,
  type WhatIfRules,
} from './whatIf'

export const DEFAULT_MOVES = 3

/** Kept free between two different addresses. The rules only object under 15; a suggestion should not cut it close. */
const TRAVEL_MIN = 30

export interface SuggestMovesOptions extends WhatIfOptions {
  /** Only times on the event's own day. Default false: any working day of the same week. */
  sameDay?: boolean
  /** Local `YYYY-MM-DDTHH:MM`: an event that starts before it stays, and nothing moves to before it. Hosts should pass the current time. */
  notBefore?: string
  /** Candidate start times every this many minutes (5 to 120, default 30). */
  stepMin?: number
  /** At most this many suggestions (default 3). */
  max?: number
}

export interface MoveSuggestion {
  eventId: string
  title: string
  from: { date: string; startTime: string; endTime: string }
  to: { date: string; startTime: string; endTime: string }
  /** `clears`: the headline goes away. `softens`: it helps, but the headline or a long run of work stays. */
  effect: 'clears' | 'softens'
  /** Every alert that goes away or softens, the headline included. */
  clearedFlags: FlagChange[]
  /** Alerts that were there before and stay, on the two days the move touches or about the week. */
  remainingFlags: FlagChange[]
  /** Other people in the event, who would have to agree. */
  others: number
}

const NOT_BEFORE_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/
const DAY_MS = 86_400_000

const clock = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

const intIn = (v: number, min: number, max: number): boolean => Number.isInteger(v) && v >= min && v <= max

/** Monday to Sunday of the week `date` is in. */
function weekOf(date: string): string[] {
  const at = Date.parse(`${date}T00:00:00Z`)
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY_MS
  return Array.from({ length: 7 }, (_, i) => new Date(monday + i * DAY_MS).toISOString().slice(0, 10))
}

const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay()

const othersIn = (e: CalendarEvent): number => Math.max(0, e.attendees.length - 1)

/** The person can move it: their own work, not somebody else's invite, a fixed meeting, a flight or half of a night. */
function canMove(e: CalendarEvent, immovable: ReadonlySet<string>): boolean {
  return (
    isWorkEvent(e) &&
    !isPersonalCommitment(e) &&
    !hasWholeWord(e.title.toLowerCase(), DEPARTURE_KEYWORDS) &&
    !immovable.has(e.id) &&
    e.isOrganizer !== false &&
    e.eventType !== 'workingLocation' &&
    e.eventType !== 'outOfOffice' &&
    e.endTime !== '24:00' &&
    !/\+\d+d$/.test(e.id) &&
    durationMinutes(e) > 0
  )
}

const address = (e: CalendarEvent): string | null => {
  const place = e.location?.trim().toLowerCase()
  return place && !place.includes('online') ? place : null
}

/** Too little time to get to or from the neighbours at another address. */
function rushed(moved: CalendarEvent, day: CalendarEvent[]): boolean {
  const here = address(moved)
  if (!here) return false
  return timedEvents(day).some(e => {
    const there = address(e)
    if (!there || there === here || isFreeBlock(e)) return false
    const [first, second] = toMinutes(e.startTime) < toMinutes(moved.startTime) ? [e, moved] : [moved, e]
    return gapBetween(first, second) < TRAVEL_MIN
  })
}

const { criticalGapMin: PAUSE_MIN, longStretchMin: LONG_RUN_MIN } = THRESHOLDS.recovery

/** The longest the day goes on without a pause, in minutes from the first start to the last end. */
function longestRun(day: CalendarEvent[]): number {
  let longest = 0
  let start = 0
  let end = -Infinity
  for (const e of timedEvents(day).filter(e => !isRestEvent(e))) {
    if (toMinutes(e.startTime) - end >= PAUSE_MIN) start = toMinutes(e.startTime)
    end = Math.max(end, toMinutes(e.endTime))
    longest = Math.max(longest, end - start)
  }
  return longest
}

/** The headline as it stands in a flag list: same rule, and same day unless it is about the week. */
function isHeadline(change: FlagChange, insight: Insight): boolean {
  if (change.flag.ruleId !== insight.ruleId) return false
  return insight.ruleId === 'bad_week_shape' || change.date === insight.affectedDate
}

/** These only add up the day (events, meeting hours): another time on the same day changes nothing. */
const ADDED_UP: ReadonlySet<RuleId> = new Set(['fragmentation', 'meeting_saturation'])

interface Try {
  event: CalendarEvent
  to: MoveSuggestion['to']
  /** Days and minutes away from where it is now. */
  days: number
  shift: number
  /** Only when the headline is a day without a pause: how long it would still go on, 0 when that is fine. */
  run: number
}

/** Every time an event could go, the least disruptive first. */
function placesToTry(
  events: CalendarEvent[],
  rules: WhatIfRules,
  step: number,
  notBefore: string,
  sameDay: boolean,
  runAfter: (event: CalendarEvent, to: Try['to']) => number | null,
): Try[] {
  const opens = toMinutes(rules.dayStart)
  const closes = toMinutes(rules.dayEnd)
  const tries: Try[] = []
  for (const event of events) {
    const length = durationMinutes(event)
    for (const date of sameDay ? [event.date] : weekOf(event.date)) {
      if (date !== event.date && !rules.workDays.includes(weekday(date))) continue
      const days = Math.abs(Date.parse(date) - Date.parse(event.date)) / DAY_MS
      for (let start = opens; start + length <= closes; start += step) {
        const shift = Math.abs(start - toMinutes(event.startTime))
        if ((days === 0 && shift === 0) || `${date}T${clock(start)}` < notBefore) continue
        const to = { date, startTime: clock(start), endTime: clock(start + length) }
        const run = runAfter(event, to)
        if (run !== null) tries.push({ event, to, days, shift, run })
      }
    }
  }
  return tries.sort(
    (a, b) =>
      Number(a.run > 0) - Number(b.run > 0) ||
      a.days - b.days ||
      a.run - b.run ||
      othersIn(a.event) - othersIn(b.event) ||
      a.shift - b.shift,
  )
}

const sameChoice = (a: MoveSuggestion, b: MoveSuggestion): boolean =>
  a.eventId === b.eventId &&
  a.to.date === b.to.date &&
  toMinutes(a.to.startTime) < toMinutes(b.to.endTime) &&
  toMinutes(b.to.startTime) < toMinutes(a.to.endTime)

/**
 * Single moves that fix the week's headline, best first: those that clear it before those that only
 * soften it, then the same day, fewer other people, and the smallest shift (for a day without a pause, the shortest run left comes before those). Alternatives never repeat
 * an overlapping time for the same event. `[]` when the week is clear, no move helps, or the options
 * cannot be used. Never throws.
 */
export function suggestMoves(week: CalendarEvent[], options: SuggestMovesOptions = {}): MoveSuggestion[] {
  const { stepMin: step = 30, max = DEFAULT_MOVES, notBefore = '', sameDay = false } = options
  if (!intIn(step, 5, 120) || !intIn(max, 1, 20) || (notBefore && !NOT_BEFORE_RE.test(notBefore))) return []

  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  const { insight } = baseline
  if (insight.isAllClear) return []

  const immovable = new Set(baseline.immovableIds)
  const aboutTheWeek = insight.ruleId === 'bad_week_shape'
  const candidates = baseline.days
    .filter(d => (aboutTheWeek ? d.flags.length > 0 || d.isHeavy : d.date === insight.affectedDate))
    .flatMap(d => timedEvents(d.events))
    .filter(e => canMove(e, immovable) && `${e.date}T${e.startTime}` >= notBefore)

  const effectOf = (before: WeekAnalysis, after: WeekAnalysis): MoveSuggestion['effect'] | null => {
    if (!diffFlags(before, after).clearedFlags.some(c => isHeadline(c, insight))) return null
    return [...surfaced(after).values()].some(c => isHeadline(c, insight)) ? 'softens' : 'clears'
  }
  const onDay = (list: CalendarEvent[], date: string) => list.filter(e => e.date === date)

  // The recovery rule is content with one pause anywhere, so moving the last of eight meetings by an
  // hour would satisfy it and leave seven in a row. The person needs the long run broken.
  const restless = insight.ruleId === 'insufficient_recovery'
  const runNow = restless ? longestRun(onDay(events, insight.affectedDate)) : 0
  const runAfter = (event: CalendarEvent, to: MoveSuggestion['to']): number | null => {
    if (to.date === event.date && ADDED_UP.has(insight.ruleId)) return null
    if (!restless) return 0
    const day = onDay(events, insight.affectedDate).filter(e => e.id !== event.id)
    if (to.date === insight.affectedDate) day.push({ ...event, ...to })
    const run = longestRun(day)
    if (run <= LONG_RUN_MIN) return 0
    return run < runNow ? run : null
  }

  // The headline's own day is far cheaper to analyse than the week, and rules out most moves.
  const dayBaseline = aboutTheWeek ? null : analyze(onDay(events, insight.affectedDate), copy)
  const withoutEvent = new Map<string, MoveSuggestion['effect'] | null>()
  const effectOnDay = (event: CalendarEvent, after: CalendarEvent[], stays: boolean) => {
    if (!dayBaseline) return 'clears'
    const known = stays ? undefined : withoutEvent.get(event.id)
    if (known !== undefined) return known
    const effect = effectOf(dayBaseline, analyze(onDay(after, insight.affectedDate), copy))
    if (!stays) withoutEvent.set(event.id, effect) // the same whichever other day it goes to
    return effect
  }

  const clears: MoveSuggestion[] = []
  const softens: MoveSuggestion[] = []
  for (const { event, to, days, run } of placesToTry(candidates, rules, step, notBefore, sameDay, runAfter)) {
    if (clears.length >= max) break // already in order: nothing later can rank higher
    const rest = events.filter(e => e.id !== event.id)
    const moved: CalendarEvent = { ...event, ...to }
    const after = [...rest, moved]

    if (dayImpact(to, rest, pendingEvents, after, baseline, rules).conflicts.length > 0) continue
    if (rushed(moved, onDay(rest, to.date))) continue
    const focusOn = focusRuleCovers(rules, weekday(to.date))
    const measured = measureRules(onDay(events, to.date), onDay(after, to.date), rules, focusOn)
    if (measured.results.some(r => r.caused)) continue
    const likely = effectOnDay(event, after, days === 0)
    if (!likely || ((run > 0 || likely === 'softens') && softens.length >= max)) continue

    const then = analyze(after, copy)
    const { newFlags, clearedFlags } = diffFlags(baseline, then)
    const onHeadline = effectOf(baseline, then)
    if (newFlags.length > 0 || !onHeadline) continue
    const effect = run > 0 ? 'softens' : onHeadline
    const touched = new Set([event.date, to.date])
    const remainingFlags = [...surfaced(then).values()].filter(
      c => touched.has(c.date) || c.flag.ruleId === 'bad_week_shape',
    )

    const suggestion: MoveSuggestion = {
      eventId: event.id,
      title: event.title,
      from: { date: event.date, startTime: event.startTime, endTime: event.endTime },
      to,
      effect,
      clearedFlags,
      remainingFlags,
      others: othersIn(event),
    }
    const list = effect === 'softens' ? softens : clears
    if (!list.some(chosen => sameChoice(chosen, suggestion))) list.push(suggestion)
  }
  return [...clears, ...softens].slice(0, max)
}
