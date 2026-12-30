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

export const NOT_BEFORE_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/
export const DAY_MS = 86_400_000

export const clock = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export const intIn = (v: number, min: number, max: number): boolean =>
  Number.isInteger(v) && v >= min && v <= max

/** Monday to Sunday of the week `date` is in. */
export function weekOf(date: string): string[] {
  const at = Date.parse(`${date}T00:00:00Z`)
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY_MS
  return Array.from({ length: 7 }, (_, i) => new Date(monday + i * DAY_MS).toISOString().slice(0, 10))
}

export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay()

export const othersIn = (e: CalendarEvent): number => Math.max(0, e.attendees.length - 1)

/** The person can move it: their own work, not somebody else's invite, a fixed meeting, a flight or half of a night. */
export function canMove(e: CalendarEvent, immovable: ReadonlySet<string>): boolean {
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

const { criticalGapMin: PAUSE_MIN } = THRESHOLDS.recovery
export const LONG_RUN_MIN = THRESHOLDS.recovery.longStretchMin

/** The longest the day goes on without a pause, in minutes from the first start to the last end. */
export function longestRun(day: CalendarEvent[]): number {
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
export function isHeadline(change: FlagChange, insight: Pick<Insight, 'ruleId' | 'affectedDate'>): boolean {
  if (change.flag.ruleId !== insight.ruleId) return false
  return insight.ruleId === 'bad_week_shape' || change.date === insight.affectedDate
}

/** These only add up the day (events, meeting hours): another time on the same day changes nothing. */
export const ADDED_UP: ReadonlySet<RuleId> = new Set(['fragmentation', 'meeting_saturation'])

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

export interface Checks {
  rules: WhatIfRules
  pendingEvents: CalendarEvent[]
}

export const onDay = (list: CalendarEvent[], date: string): CalendarEvent[] =>
  list.filter(e => e.date === date)

/** The week with the move made, or null when it overlaps something, cuts travel close or breaks one of the person's rules. */
export function fits(
  event: CalendarEvent,
  to: MoveSuggestion['to'],
  events: CalendarEvent[],
  baseline: WeekAnalysis,
  { rules, pendingEvents }: Checks,
): CalendarEvent[] | null {
  const rest = events.filter(e => e.id !== event.id)
  const moved: CalendarEvent = { ...event, ...to }
  const after = [...rest, moved]
  if (dayImpact(to, rest, pendingEvents, after, baseline, rules).conflicts.length > 0) return null
  if (rushed(moved, onDay(rest, to.date))) return null
  const focusOn = focusRuleCovers(rules, weekday(to.date))
  const measured = measureRules(onDay(events, to.date), onDay(after, to.date), rules, focusOn)
  return measured.results.some(r => r.caused) ? null : after
}

/** The events behind an alert: those the week-shape or the late-evening rule names, or those of the week's heavy days; otherwise the day's. */
export function behind(
  baseline: WeekAnalysis,
  about: Pick<Insight, 'ruleId' | 'affectedDate'>,
): CalendarEvent[] {
  const aboutTheWeek = about.ruleId === 'bad_week_shape'
  // Clearing the afternoon would hide a late evening, not end it: that alert is only about the evening.
  const flags = aboutTheWeek
    ? baseline.flags
    : about.ruleId === 'late_day_spill'
      ? (baseline.days.find(d => d.date === about.affectedDate)?.flags ?? []).filter(
          f => f.ruleId === about.ruleId,
        )
      : []
  const named = new Set(flags.flatMap(f => f.eventIds))
  return baseline.days
    .filter(d =>
      aboutTheWeek ? named.size > 0 || d.isHeavy || d.flags.length > 0 : d.date === about.affectedDate,
    )
    .flatMap(d => timedEvents(d.events))
    .filter(e => named.size === 0 || named.has(e.id))
}

/** The events behind the headline that the person could move. */
function movable(baseline: WeekAnalysis, notBefore: string): CalendarEvent[] {
  const immovable = new Set(baseline.immovableIds)
  return behind(baseline, baseline.insight).filter(
    e => canMove(e, immovable) && `${e.date}T${e.startTime}` >= notBefore,
  )
}

export const usable = (step: number, notBefore: string): boolean =>
  intIn(step, 5, 120) && (!notBefore || NOT_BEFORE_RE.test(notBefore))

/** What is left on the days a change touches, or about the week. */
export const remainingOn = (then: WeekAnalysis, touched: ReadonlySet<string>): FlagChange[] =>
  [...surfaced(then).values()].filter(c => touched.has(c.date) || c.flag.ruleId === 'bad_week_shape')

export const slotOf = ({ date, startTime, endTime }: CalendarEvent): MoveSuggestion['to'] => ({
  date,
  startTime,
  endTime,
})

/**
 * Single moves that fix the week's headline, best first: those that clear it before those that only
 * soften it, then the same day, fewer other people, and the smallest shift (for a day without a pause, the shortest run left comes before those). Alternatives never repeat
 * an overlapping time for the same event. `[]` when the week is clear, no move helps, or the options
 * cannot be used. Never throws.
 */
export function suggestMoves(week: CalendarEvent[], options: SuggestMovesOptions = {}): MoveSuggestion[] {
  const { stepMin: step = 30, max = DEFAULT_MOVES, notBefore = '', sameDay = false } = options
  if (!usable(step, notBefore) || !intIn(max, 1, 20)) return []

  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  const { insight } = baseline
  if (insight.isAllClear) return []

  const aboutTheWeek = insight.ruleId === 'bad_week_shape'
  const candidates = movable(baseline, notBefore)

  const effectOf = (before: WeekAnalysis, after: WeekAnalysis): MoveSuggestion['effect'] | null => {
    if (!diffFlags(before, after).clearedFlags.some(c => isHeadline(c, insight))) return null
    return [...surfaced(after).values()].some(c => isHeadline(c, insight)) ? 'softens' : 'clears'
  }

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
    const after = fits(event, to, events, baseline, { rules, pendingEvents })
    if (!after) continue
    const likely = effectOnDay(event, after, days === 0)
    if (!likely || ((run > 0 || likely === 'softens') && softens.length >= max)) continue

    const then = analyze(after, copy)
    const { newFlags, clearedFlags } = diffFlags(baseline, then)
    const onHeadline = effectOf(baseline, then)
    if (newFlags.length > 0 || !onHeadline) continue
    const effect = run > 0 ? 'softens' : onHeadline
    const suggestion: MoveSuggestion = {
      eventId: event.id,
      title: event.title,
      from: slotOf(event),
      to,
      effect,
      clearedFlags,
      remainingFlags: remainingOn(then, new Set([event.date, to.date])),
      others: othersIn(event),
    }
    const list = effect === 'softens' ? softens : clears
    if (!list.some(chosen => sameChoice(chosen, suggestion))) list.push(suggestion)
  }
  return [...clears, ...softens].slice(0, max)
}

export const DEFAULT_PLAN_MOVES = 2

export interface SuggestPlanOptions extends Omit<SuggestMovesOptions, 'max'> {
  /** At most this many moves (1 to 3, default 2). */
  maxMoves?: number
}

export type PlanStep = Pick<MoveSuggestion, 'eventId' | 'title' | 'from' | 'to' | 'others'>

export interface MovePlan {
  /** In the order to make them. Stopping after any of them leaves no new alert, overlap or broken rule. */
  steps: PlanStep[]
  /** Of the whole plan. More than one step always `clears`. */
  effect: MoveSuggestion['effect']
  clearedFlags: FlagChange[]
  remainingFlags: FlagChange[]
}

/** Places kept for a step while looking for the next one, and weeks analysed before giving up. */
const PLACES_PER_STEP = 2
const PLAN_BUDGET = 200

/** Every group of `size` events, those that involve fewer other people first, then the least meeting time. */
export function groups(events: CalendarEvent[], size: number): CalendarEvent[][] {
  const pick = (from: number, left: number): CalendarEvent[][] =>
    left === 0
      ? [[]]
      : events.slice(from).flatMap((e, i) => pick(from + i + 1, left - 1).map(rest => [e, ...rest]))
  const sum = (group: CalendarEvent[], of: (e: CalendarEvent) => number) =>
    group.reduce((n, e) => n + of(e), 0)
  return pick(0, size).sort(
    (a, b) => sum(a, othersIn) - sum(b, othersIn) || sum(a, durationMinutes) - sum(b, durationMinutes),
  )
}

/**
 * The fewest moves that fix the week's headline. One move when one clears it; otherwise two (or up to
 * `maxMoves`) that clear it together; otherwise the one that softens it. More is only asked of the
 * person when it solves the problem. Each step is checked like a single move, on the week the steps
 * before it leave. `null` when the week is clear, nothing helps, or the options cannot be used.
 * Read-only. Never throws.
 */
export function suggestPlan(week: CalendarEvent[], options: SuggestPlanOptions = {}): MovePlan | null {
  const { maxMoves = DEFAULT_PLAN_MOVES, stepMin: step = 30, notBefore = '', sameDay = false } = options
  if (!intIn(maxMoves, 1, 3)) return null
  const [single] = suggestMoves(week, { ...options, max: 1 })
  const alone: MovePlan | null = single
    ? {
        steps: [
          {
            eventId: single.eventId,
            title: single.title,
            from: single.from,
            to: single.to,
            others: single.others,
          },
        ],
        effect: single.effect,
        clearedFlags: single.clearedFlags,
        remainingFlags: single.remainingFlags,
      }
    : null
  if (alone?.effect === 'clears' || !usable(step, notBefore)) return alone

  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  const { insight } = baseline
  if (insight.isAllClear) return null
  const aboutTheWeek = insight.ruleId === 'bad_week_shape'
  const restless = insight.ruleId === 'insufficient_recovery'

  let budget = PLAN_BUDGET
  /** The headline is gone, and so is the long run behind it. */
  const solved = (list: CalendarEvent[], then: WeekAnalysis): boolean =>
    ![...surfaced(then).values()].some(c => isHeadline(c, insight)) &&
    (!restless || longestRun(onDay(list, insight.affectedDate)) <= LONG_RUN_MIN)
  // The headline's own day is far cheaper to analyse than the week.
  const mayBeSolved = (list: CalendarEvent[]): boolean => {
    if (aboutTheWeek) budget--
    const part = aboutTheWeek ? list : onDay(list, insight.affectedDate)
    return solved(part, analyze(part, copy))
  }

  type State = { events: CalendarEvent[]; analysis: WeekAnalysis }
  const place = (state: State, [event, ...others]: CalendarEvent[]): State | null => {
    let kept = 0
    const useful = (e: CalendarEvent, to: Try['to']) =>
      to.date === e.date && ADDED_UP.has(insight.ruleId) ? null : 0
    for (const { to } of placesToTry([event], rules, step, notBefore, sameDay, useful)) {
      if (budget <= 0 || kept >= PLACES_PER_STEP) return null
      const after = fits(event, to, state.events, state.analysis, { rules, pendingEvents })
      if (!after || (others.length === 0 && !mayBeSolved(after))) continue
      budget--
      const analysis = analyze(after, copy)
      if (diffFlags(state.analysis, analysis).newFlags.length > 0) continue
      const next = { events: after, analysis }
      if (others.length === 0) {
        if (solved(after, analysis)) return next
        continue
      }
      kept++
      const done = place(next, others)
      if (done) return done
    }
    return null
  }

  const candidates = movable(baseline, notBefore)
  for (let size = 2; size <= maxMoves; size++) {
    for (const group of groups(candidates, size)) {
      if (budget <= 0) return alone
      // If the day is not fixed without these events at all, no other time for them fixes it.
      if (!mayBeSolved(events.filter(e => !group.some(g => g.id === e.id)))) continue
      const done = place({ events, analysis: baseline }, group)
      if (!done) continue
      const steps = group.map((event): PlanStep => {
        const to = slotOf(done.events.find(e => e.id === event.id)!)
        return { eventId: event.id, title: event.title, from: slotOf(event), to, others: othersIn(event) }
      })
      return {
        steps,
        effect: 'clears',
        clearedFlags: diffFlags(baseline, done.analysis).clearedFlags,
        remainingFlags: remainingOn(done.analysis, new Set(steps.flatMap(s => [s.from.date, s.to.date]))),
      }
    }
  }
  return alone
}
