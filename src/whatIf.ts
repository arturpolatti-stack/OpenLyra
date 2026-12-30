/**
 * "What happens to the day if the meeting goes here?"
 *
 * An assistant (or a person) proposes a slot. `whatIf` runs the week with and
 * without it and reports what changes, as facts: which of the person's three
 * rules the slot would break, which alerts it would create or clear, which
 * events it overlaps and whether those can move. `compareSlots` does that for
 * several slots and ranks them.
 *
 * It is read-only. It never writes the learning store, never records a
 * sighting, and never books or moves anything: the answer is information for a
 * person to decide on, not permission to act. Wording is left to the host; this
 * module returns structure.
 *
 * Not in this cut: exceptions that expire, and a version of the result that is
 * safe to hand to an outside assistant (titles of other events appear in
 * `conflicts` and in flag text, so do not forward a result as it is).
 */

import type { CalendarEvent, Flag, WeekAnalysis } from './types'
import { EN_COPY, type Copy } from './copy'
import { sanitizeEvents } from './sanitizeEvents'
import { preScanWeek } from './calendarPreScan'
import { runCore } from './analysis'
import { suppressReason } from './triage'
import { getQuietedRules } from './calibration'
import { isAwayDay, isFreeBlock, isLongAllDay, isMeeting, isPendingInvite } from './eventPredicates'
import { getPersonRuleOverrides } from './personRules'
import { toMinutes, durationMinutes, timedEvents } from './time'

/** The three rules the person controls. All times are local HH:MM. */
export interface WhatIfRules {
  /** The part of the day the rules look at. */
  dayStart: string
  dayEnd: string
  /** Rule 1: keep at least one free stretch this long (minutes), on `focusDays`. */
  minFocusMin: number
  /**
   * The days rule 1 applies to, 0 = Sunday … 6 = Saturday ("two hours in a row on Tuesdays and Thursdays").
   * Omitted or empty: every day. On another day the rule is not held against a slot and no focus is counted as lost.
   */
  focusDays?: number[]
  /** Rule 2: no meetings inside these windows. */
  noMeetingWindows: Array<{ start: string; end: string }>
  /** Rule 3: meetings with less than `runGapMin` between them count as one run; a run may not exceed this many minutes of meeting. */
  maxMeetingRunMin: number
  runGapMin: number
  /** The days the person works, 0 = Sunday … 6 = Saturday. A slot on another day is a cost, not a block. */
  workDays: number[]
}

export const DEFAULT_WHAT_IF_RULES: WhatIfRules = {
  dayStart: '09:00',
  dayEnd: '18:00',
  minFocusMin: 120,
  noMeetingWindows: [{ start: '12:00', end: '13:00' }],
  maxMeetingRunMin: 180,
  runGapMin: 10,
  workDays: [1, 2, 3, 4, 5],
}

export interface Slot {
  date: string
  /**
   * Only for a slot that runs past midnight: the next day's date, with `endTime` on that day
   * (23:00 → 01:00 is `date` D, `endDate` D+1, `endTime` '01:00'). Without it, the slot ends the same day.
   */
  endDate?: string
  startTime: string
  endTime: string
  /** Shown back to the person only. Defaults to "Proposed meeting". */
  title?: string
  /** Defaults to two people, so the slot is read as a meeting. */
  attendees?: string[]
}

export type RuleName = 'focus' | 'window' | 'run'

export interface RuleResult {
  rule: RuleName
  /** The slot makes this rule fail where it held before (or makes a failing rule worse). */
  caused: boolean
  /** Numbers behind it: minutes before and after, or the windows hit. */
  before: number
  after: number
  /** The person's own limit this was measured against: minutes (focus: at least, run: at most); 0 for windows. */
  limit: number
  detail?: string[]
  /** The rule does not apply on this day (the person chose other days for it): it never counts as caused or lost. */
  off?: boolean
}

export interface Overlap {
  id: string
  title: string
  startTime: string
  endTime: string
  /** False when the engine reads the event as fixed (a recurring or large meeting, a learned one). */
  movable: boolean
  /** The whole day is marked away (out of office, holiday): `startTime`-`endTime` is the whole day. */
  allDay?: boolean
  /** An all-day event of several days that is not an absence (a conference, a trip): a cost, never a block. */
  multiDay?: boolean
  /** An invite the person has not answered: overlapping it costs, but never blocks. */
  pending?: boolean
}

export interface FlagChange {
  date: string
  flag: Flag
}

export interface Impact {
  slot: Slot
  verdict: 'clean' | 'costly' | 'blocked'
  rules: RuleResult[]
  conflicts: Overlap[]
  /** Alerts the person would see with the slot that they do not see without it (or that get worse). */
  newFlags: FlagChange[]
  /** Alerts they see now that the slot would clear or soften. */
  clearedFlags: FlagChange[]
  /** Free stretches of at least `minFocusMin` in the day, before and after. */
  focusStretches: { before: number; after: number }
  cost: {
    rulesBroken: number
    newCritical: number
    newWarnings: number
    conflicts: number
    lostFocusMin: number
    /** 1 for each of: outside the person's working hours, on a day they do not work. */
    offHours: number
  }
  /** Where the slot sits against the person's working time. Soft: it makes the slot `costly`, never `blocked`. */
  offHours: { outsideHours: boolean; nonWorkDay: boolean }
}

export interface WhatIfOptions {
  rules?: Partial<WhatIfRules>
  copy?: Copy
}

export interface Comparison {
  /** Best first. Always every slot given, so the person can see the cost of each. */
  ranked: Impact[]
  /** The first slot with verdict "clean", or null: sometimes the right answer is to suggest nothing. */
  best: Impact | null
}

const SLOT_ID = '__lyra_what_if_slot__'

function resolveRules(partial?: Partial<WhatIfRules>): WhatIfRules {
  return { ...DEFAULT_WHAT_IF_RULES, ...getPersonRuleOverrides(), ...partial }
}

export function focusRuleCovers(rules: WhatIfRules, weekday: number): boolean {
  return !rules.focusDays?.length || rules.focusDays.includes(weekday)
}

function slotEvent(slot: Slot): CalendarEvent {
  return {
    id: SLOT_ID,
    title: slot.title ?? 'Proposed meeting',
    date: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    location: null,
    attendees: slot.attendees && slot.attendees.length > 0 ? slot.attendees : ['you', 'guest'],
  }
}

/** The slot as an engine event; throws for a slot that is not a same-day, forward range of valid times. */
function validSlot(slot: Slot): CalendarEvent[] {
  const events = sanitizeEvents([slotEvent(slot)])
  const ok =
    events.length === 1 &&
    events[0].date === slot.date &&
    toMinutes(events[0].endTime) > toMinutes(events[0].startTime)
  if (!ok || toMinutes(slot.endTime) <= toMinutes(slot.startTime)) {
    throw new RangeError(
      'whatIf: the slot needs a valid date and a start time before its end time on the same day',
    )
  }
  return events
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** The slot as same-day pieces: one, or two when it runs past midnight into the next day. */
function slotPieces(slot: Slot): Slot[] {
  if (slot.endDate === undefined) return [slot]
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(slot.date) ||
    Number.isNaN(Date.parse(slot.date)) ||
    slot.endDate !== nextDay(slot.date)
  ) {
    throw new RangeError('whatIf: endDate must be the day right after date')
  }
  const { endDate, ...rest } = slot
  if (toMinutes(slot.endTime) === 0) return [{ ...rest, endTime: '24:00' }] // ends exactly at midnight
  return [
    { ...rest, endTime: '24:00' },
    { ...rest, date: endDate, startTime: '00:00' },
  ]
}

// ── rule measurements ───────────────────────────────────────────────────────

/** Free stretches (minutes) between the busy events inside [dayStart, dayEnd]. */
function freeStretches(events: CalendarEvent[], rules: WhatIfRules): number[] {
  const from = toMinutes(rules.dayStart)
  const to = toMinutes(rules.dayEnd)
  const busy = timedEvents(events)
    .filter(e => !isFreeBlock(e))
    .map(e => [Math.max(from, toMinutes(e.startTime)), Math.min(to, toMinutes(e.endTime))] as const)
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0])
  const out: number[] = []
  let cursor = from
  for (const [s, e] of busy) {
    if (s > cursor) out.push(s - cursor)
    cursor = Math.max(cursor, e)
  }
  if (to > cursor) out.push(to - cursor)
  return out
}

/** Longest run of meetings with less than `runGapMin` between them, in meeting minutes. */
function longestMeetingRun(events: CalendarEvent[], rules: WhatIfRules): number {
  const meetings = timedEvents(events).filter(isMeeting)
  let best = 0
  let run = 0
  let lastEnd = -Infinity
  for (const m of meetings) {
    const start = toMinutes(m.startTime)
    run = start - lastEnd < rules.runGapMin ? run + durationMinutes(m) : durationMinutes(m)
    lastEnd = Math.max(lastEnd, toMinutes(m.endTime))
    best = Math.max(best, run)
  }
  return best
}

function windowsHit(events: CalendarEvent[], rules: WhatIfRules): string[] {
  const hit: string[] = []
  for (const w of rules.noMeetingWindows) {
    const ws = toMinutes(w.start)
    const we = toMinutes(w.end)
    const touched = timedEvents(events)
      .filter(isMeeting)
      .some(e => toMinutes(e.startTime) < we && toMinutes(e.endTime) > ws)
    if (touched) hit.push(`${w.start}-${w.end}`)
  }
  return hit
}

export function measureRules(
  day: CalendarEvent[],
  dayWith: CalendarEvent[],
  rules: WhatIfRules,
  focusOn: boolean,
) {
  const stretchesBefore = freeStretches(day, rules)
  const stretchesAfter = freeStretches(dayWith, rules)
  const longest = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b), 0)
  const focusBefore = longest(stretchesBefore)
  const focusAfter = longest(stretchesAfter)

  const runBefore = longestMeetingRun(day, rules)
  const runAfter = longestMeetingRun(dayWith, rules)

  const hitBefore = windowsHit(day, rules)
  const hitAfter = windowsHit(dayWith, rules)
  const newlyHit = hitAfter.filter(w => !hitBefore.includes(w))

  const results: RuleResult[] = [
    {
      rule: 'focus',
      caused: focusOn && focusAfter < rules.minFocusMin && focusAfter < focusBefore,
      before: focusBefore,
      after: focusAfter,
      limit: rules.minFocusMin,
      ...(focusOn ? {} : { off: true }),
    },
    {
      rule: 'window',
      caused: newlyHit.length > 0,
      before: hitBefore.length,
      after: hitAfter.length,
      limit: 0,
      detail: newlyHit,
    },
    {
      rule: 'run',
      caused: runAfter > rules.maxMeetingRunMin && runAfter > runBefore,
      before: runBefore,
      after: runAfter,
      limit: rules.maxMeetingRunMin,
    },
  ]
  const countLong = (xs: number[]) => xs.filter(x => x >= rules.minFocusMin).length
  return { results, focusStretches: { before: countLong(stretchesBefore), after: countLong(stretchesAfter) } }
}

// ── alerts the person would see ─────────────────────────────────────────────

const SEVERITY_RANK = { warning: 1, critical: 2 } as const

/** The alerts the person would see, the worst of each kind per day. */
export function surfaced(analysis: WeekAnalysis): Map<string, FlagChange> {
  const quieted = getQuietedRules()
  // A flag about the whole week is the same flag even when the first day of the week changes.
  const all = [
    ...analysis.days.flatMap(d => d.flags.map(flag => ({ date: d.date, flag, week: false }))),
    ...analysis.flags.map(flag => ({ date: analysis.days[0]?.date ?? '', flag, week: true })),
  ].filter(({ flag }) => !suppressReason(flag) && !(flag.severity === 'warning' && quieted.has(flag.ruleId)))
  const byKey = new Map<string, FlagChange>()
  for (const item of all) {
    const key = `${item.week ? 'week' : item.date}|${item.flag.ruleId}|${item.flag.kind ?? ''}`
    const prev = byKey.get(key)
    if (!prev || SEVERITY_RANK[item.flag.severity] > SEVERITY_RANK[prev.flag.severity])
      byKey.set(key, { date: item.date, flag: item.flag })
  }
  return byKey
}

export function diffFlags(before: WeekAnalysis, after: WeekAnalysis) {
  const b = surfaced(before)
  const a = surfaced(after)
  const newFlags: FlagChange[] = []
  const clearedFlags: FlagChange[] = []
  for (const [key, item] of a) {
    const old = b.get(key)
    if (!old || SEVERITY_RANK[item.flag.severity] > SEVERITY_RANK[old.flag.severity]) newFlags.push(item)
  }
  for (const [key, item] of b) {
    const now = a.get(key)
    if (!now || SEVERITY_RANK[now.flag.severity] < SEVERITY_RANK[item.flag.severity]) clearedFlags.push(item)
  }
  return { newFlags, clearedFlags }
}

// ── public API ──────────────────────────────────────────────────────────────

export function analyze(events: CalendarEvent[], copy: Copy): WeekAnalysis {
  // recordPatterns=false: a hypothetical week must not teach the engine anything.
  return runCore(events, preScanWeek(events), false, copy)
}

/** What one same-day piece of the slot does to its day: the three rules and the overlaps. */
export function dayImpact(
  slot: Slot,
  events: CalendarEvent[],
  pendingEvents: CalendarEvent[],
  withSlot: CalendarEvent[],
  baseline: WeekAnalysis,
  rules: WhatIfRules,
) {
  const dayBefore = events.filter(e => e.date === slot.date)
  const dayAfter = withSlot.filter(e => e.date === slot.date)
  const weekday = new Date(`${slot.date}T00:00:00Z`).getUTCDay()
  const focusOn = focusRuleCovers(rules, weekday)
  const { results, focusStretches } = measureRules(dayBefore, dayAfter, rules, focusOn)

  const immovable = new Set(baseline.immovableIds)
  const start = toMinutes(slot.startTime)
  const end = toMinutes(slot.endTime)
  // A free block ("Free", "Bloqueio") is time the person keeps open: it takes no free time above, so it is not an overlap either.
  const conflicts: Overlap[] = timedEvents(dayBefore)
    .filter(e => !isFreeBlock(e) && toMinutes(e.startTime) < end && toMinutes(e.endTime) > start)
    .map(e => ({
      id: e.id,
      title: e.title,
      startTime: e.startTime,
      endTime: e.endTime,
      movable: !immovable.has(e.id),
    }))

  // A day marked away (out of office, holiday, offline) takes the slot out of the running, whatever the hour.
  for (const e of events) {
    const lastDay = typeof e.endDate === 'string' && e.endDate > e.date ? e.endDate : e.date
    if (isAwayDay(e) && e.date <= slot.date && slot.date <= lastDay) {
      conflicts.push({
        id: e.id,
        title: e.title,
        startTime: '00:00',
        endTime: '24:00',
        movable: false,
        allDay: true,
      })
    }
  }

  // A conference or a trip over several days is not a "no", but meeting on top of it costs.
  for (const e of events) {
    const lastDay = typeof e.endDate === 'string' && e.endDate > e.date ? e.endDate : e.date
    if (isLongAllDay(e) && e.date <= slot.date && slot.date <= lastDay) {
      conflicts.push({
        id: e.id,
        title: e.title,
        startTime: '00:00',
        endTime: '24:00',
        movable: true,
        allDay: true,
        multiDay: true,
      })
    }
  }

  // An unanswered invite is not part of the week yet, so it takes no part in the rules above;
  // but putting something on top of it is still a cost, never a block.
  for (const e of pendingEvents) {
    if (e.date !== slot.date || e.isAllDay || isFreeBlock(e)) continue
    if (toMinutes(e.startTime) < end && toMinutes(e.endTime) > start) {
      conflicts.push({
        id: e.id,
        title: e.title,
        startTime: e.startTime,
        endTime: e.endTime,
        movable: true,
        pending: true,
      })
    }
  }

  return { results, focusStretches, conflicts }
}

function impactOf(
  slot: Slot,
  events: CalendarEvent[],
  pendingEvents: CalendarEvent[],
  baseline: WeekAnalysis,
  rules: WhatIfRules,
  copy: Copy,
): Impact {
  const pieces = slotPieces(slot)
  const withSlot = [...events, ...pieces.flatMap(validSlot)]
  const after = analyze(withSlot, copy)
  const days = pieces.map(piece => dayImpact(piece, events, pendingEvents, withSlot, baseline, rules))

  // A slot over midnight is judged on both days: a rule is caused if either day caused it.
  const results: RuleResult[] = days[0].results.map((first, index) => {
    const each = days.map(d => d.results[index])
    const worst = each.find(r => r.caused) ?? first
    const detail = each.flatMap(r => r.detail ?? [])
    return { ...worst, caused: each.some(r => r.caused), ...(detail.length > 0 ? { detail } : {}) }
  })
  const seen = new Set<string>()
  const conflicts = days
    .flatMap(d => d.conflicts)
    .filter(c => (seen.has(c.id) ? false : (seen.add(c.id), true)))
  const loss = (d: (typeof days)[number]) => {
    const f = d.results.find(r => r.rule === 'focus')!
    return f.off ? 0 : Math.max(0, f.before - f.after)
  }
  const focusStretches = days.reduce((a, d) => (loss(d) > loss(a) ? d : a)).focusStretches

  const offHours = {
    outsideHours: pieces.some(
      p =>
        toMinutes(p.startTime) < toMinutes(rules.dayStart) || toMinutes(p.endTime) > toMinutes(rules.dayEnd),
    ),
    nonWorkDay: pieces.some(p => !rules.workDays.includes(new Date(`${p.date}T00:00:00Z`).getUTCDay())),
  }

  const { newFlags, clearedFlags } = diffFlags(baseline, after)
  const cost = {
    rulesBroken: results.filter(r => r.caused).length,
    newCritical: newFlags.filter(f => f.flag.severity === 'critical').length,
    newWarnings: newFlags.filter(f => f.flag.severity === 'warning').length,
    conflicts: conflicts.length,
    lostFocusMin: days.reduce((sum, d) => sum + loss(d), 0),
    offHours: Number(offHours.outsideHours) + Number(offHours.nonWorkDay),
  }
  const blocked = conflicts.some(c => !c.movable)
  const costly =
    cost.rulesBroken > 0 ||
    cost.newCritical > 0 ||
    cost.newWarnings > 0 ||
    cost.conflicts > 0 ||
    cost.offHours > 0
  return {
    slot,
    verdict: blocked ? 'blocked' : costly ? 'costly' : 'clean',
    rules: results,
    conflicts,
    newFlags,
    clearedFlags,
    focusStretches,
    cost,
    offHours,
  }
}

export function prepare(week: CalendarEvent[], options: WhatIfOptions) {
  const copy = options.copy ?? EN_COPY
  const all = sanitizeEvents(week)
  const events = all.filter(e => !isPendingInvite(e))
  const pendingEvents = all.filter(isPendingInvite)
  return { copy, events, pendingEvents, rules: resolveRules(options.rules), baseline: analyze(events, copy) }
}

export interface FocusWindow {
  date: string
  /** The longest free stretch of the day, in minutes (0 when there is none). */
  longestMin: number
  /** The stretch the person asked to keep, in minutes. */
  wantedMin: number
  /** Whether the focus rule covers this weekday. */
  applies: boolean
  /** True when the rule covers the day and the longest free stretch is at least `wantedMin`. */
  kept: boolean
}

/** Is the person's continuous window still there on this day? Pending invites do not count as busy. */
export function focusWindow(week: CalendarEvent[], date: string, options: WhatIfOptions = {}): FocusWindow {
  const { events, rules } = prepare(week, options)
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  const applies = focusRuleCovers(rules, weekday)
  const longestMin = Math.max(
    0,
    ...freeStretches(
      events.filter(e => e.date === date),
      rules,
    ),
  )
  return {
    date,
    longestMin,
    wantedMin: rules.minFocusMin,
    applies,
    kept: applies && longestMin >= rules.minFocusMin,
  }
}

/** What the day looks like with this slot, compared with without it. */
export function whatIf(week: CalendarEvent[], slot: Slot, options: WhatIfOptions = {}): Impact {
  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  return impactOf(slot, events, pendingEvents, baseline, rules, copy)
}

const VERDICT_ORDER = { clean: 0, costly: 1, blocked: 2 } as const

/** Several slots, best first. `best` is null when none of them is clean. */
export function compareSlots(week: CalendarEvent[], slots: Slot[], options: WhatIfOptions = {}): Comparison {
  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  const impacts = slots.map(s => impactOf(s, events, pendingEvents, baseline, rules, copy))
  const ranked = impacts
    .map((impact, index) => ({ impact, index }))
    .sort((x, y) => {
      const a = x.impact
      const b = y.impact
      return (
        VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] ||
        a.cost.rulesBroken - b.cost.rulesBroken ||
        a.cost.newCritical - b.cost.newCritical ||
        a.cost.conflicts - b.cost.conflicts ||
        a.cost.offHours - b.cost.offHours ||
        a.cost.newWarnings - b.cost.newWarnings ||
        a.cost.lostFocusMin - b.cost.lostFocusMin ||
        x.index - y.index // otherwise the order given
      )
    })
    .map(r => r.impact)
  const best = ranked.find(i => i.verdict === 'clean') ?? null
  return { ranked, best }
}
