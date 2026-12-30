/**
 * "What keeps going wrong?"
 *
 * Every other question here is about one week. Some problems are not: the meeting that runs into the dentist
 * does it every Tuesday, and moving this week's occurrence only means moving it again next week.
 * `recurringProblems` reads several weeks, finds the alerts that come back on the same weekday, and looks for
 * one change to one repeating event that would have ended them.
 *
 * Nothing here is a guess about habits. Both the cause and the fix are tested on the weeks as they were:
 *  - a series is a cause when the alert goes away in most of those weeks once the series is taken out;
 *  - a fix is made in every week, and each week is analysed again. `replay` says in how many the alert would
 *    have been settled, and in how many the new time would not have worked.
 *
 * When no single series is the cause, `causes` is empty and `regulars` tells the two reasons apart: too many
 * repeating events on one day, or something different going wrong each time.
 *
 * Read-only: it changes nothing in a calendar, and teaches the engine nothing.
 */

import {
  CUTS,
  EFFORT,
  HELPED_BY_SHORTER,
  moveEffort,
  settledBy,
  SHORTEST_MIN,
  whyHeld,
  type Change,
  type Held,
} from './decide'
import { isFocusBlock, isPersonalCommitment } from './eventPredicates'
import {
  ADDED_UP,
  canMove,
  clock,
  DAY_MS,
  fits,
  intIn,
  onDay,
  othersIn,
  weekday,
  weekOf,
} from './suggestMoves'
import { foldAccents } from './textMatch'
import { durationMinutes, timedEvents, toMinutes } from './time'
import type { CalendarEvent, Flag, WeekAnalysis } from './types'
import { analyze, prepare, surfaced, type FlagChange, type WhatIfOptions } from './whatIf'

export interface SeriesSlot {
  /** Days of the week it is on, 0 = Sunday to 6 = Saturday. */
  weekdays: number[]
  startTime: string
  endTime: string
}

export interface Series {
  /** The host's `seriesId`, or one made of the title and time. The same in every reading. */
  id: string
  title: string
  /** When it usually is. An occurrence moved by hand does not count. */
  slot: SeriesSlot
  /** Weeks it was in. */
  weeks: number
  /** Other people invited, in the latest occurrence. */
  others: number
}

export interface SeriesFix {
  /** `move` and `shorten` are the person's own series; `ask` is for one somebody else runs; `leave` is an optional one. */
  kind: 'move' | 'shorten' | 'ask' | 'leave'
  series: Series
  /** The new time, every week. Absent when leaving. */
  to?: SeriesSlot
  /** Out of the weeks with the problem, how many this would have settled. And weeks, of all those read, in which it would not have fitted or would have caused another alert. */
  replay: { settled: number; of: number; clashes: number }
  /** What it asks of people, once. Same points as `decide`. */
  effort: number
}

export interface RecurringProblem {
  /** Stable from one reading to the next, so that an answer to it can be remembered. */
  id: string
  weekday: number
  /** The alert in the latest week it was in. */
  flag: Flag
  /** Days it was on, oldest first. */
  dates: string[]
  /** How many of these weekdays had anything on them. */
  of: number
  /** Repeating events without which most of those days would have had no alert, the one that matters most first. */
  causes: Series[]
  /** Every repeating event that was there on most of those days, cause or not. */
  regulars: Series[]
  fix: SeriesFix | null
  /** Other ways, each with another series or another kind of change. */
  alternatives: SeriesFix[]
  /** Recurring problems the same fix settles. They are not listed again. */
  alsoSettles: Array<Pick<RecurringProblem, 'id' | 'weekday' | 'flag' | 'dates' | 'of'>>
  /** Without a fix: why each cause stays as it is. */
  held: Array<{ series: Series; why: Held['why'] }>
}

export interface RecurringProblemsOptions extends WhatIfOptions {
  /** Weeks an alert has to come back in (2 to 12, default 3). */
  minWeeks?: number
  /** At most this many problems (1 to 10, default 3). */
  max?: number
  /** Series to leave as they are, by `Series.id`. */
  keep?: readonly string[]
  /** Minutes between the start times to try (5 to 120, default 30). */
  stepMin?: number
}

/** The share of days a problem, a cause or a fix has to hold for. */
const MOST = 0.6
/** The share of weeks in which a new time may turn out not to work. */
const FEW = 0.25
/** What a week without the problem is worth, and what a week with a clash costs, in points of effort. */
const WEEK_SETTLED = 10
const WEEK_CLASHES = 12
/** New times looked at in full, for each problem. */
const BUDGET = 40
const ALTERNATIVES = 2
/** Fixes compared by what else they settle. */
const COMPARED = 8
/** Problems looked into, before the ones with an answer are put first. */
const LOOKED_INTO = 6

interface ReadWeek {
  monday: string
  read: ReturnType<typeof prepare>
}

interface Occurrence {
  week: ReadWeek
  event: CalendarEvent
}

interface Known extends Series {
  /** Those at the usual time only. */
  occurrences: Occurrence[]
  latest: Occurrence
}

interface Found extends Pick<RecurringProblem, 'id' | 'weekday' | 'flag' | 'dates' | 'of'> {
  key: string
  days: Array<{ week: ReadWeek; change: FlagChange }>
}

interface Edit {
  kind: SeriesFix['kind']
  series: Known
  /** Days later in the week, for a series on one day. */
  shift: number
  startTime?: string
  endTime?: string
  effort: number
}

const plusDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

const flagKey = ({ flag }: Pick<FlagChange, 'flag'>): string => `${flag.ruleId}|${flag.kind ?? ''}`

const mostCommon = (values: string[]): string => {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  // The latest wins a tie: the time may have changed for good.
  return [...counts].reduce((best, entry) => (entry[1] >= best[1] ? entry : best))[0]
}

function splitWeeks(events: CalendarEvent[], options: WhatIfOptions): ReadWeek[] {
  const byMonday = new Map<string, CalendarEvent[]>()
  for (const e of events) {
    if (typeof e?.date !== 'string' || Number.isNaN(Date.parse(`${e.date}T00:00:00Z`))) continue
    const [monday] = weekOf(e.date)
    byMonday.set(monday, [...(byMonday.get(monday) ?? []), e])
  }
  return [...byMonday]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monday, list]) => ({ monday, read: prepare(list, options) }))
}

/** What repeats: by the host's id, or the same title at the same time. */
function findSeries(weeks: ReadWeek[], minWeeks: number): Known[] {
  const groups = new Map<string, Occurrence[]>()
  for (const week of weeks) {
    // From the analysis: only there does an event say what kind it is.
    for (const event of week.read.baseline.days.flatMap(d => timedEvents(d.events))) {
      const key =
        event.seriesId ??
        `${foldAccents(event.title).trim().toLowerCase()}|${event.startTime}|${event.endTime}`
      groups.set(key, [...(groups.get(key) ?? []), { week, event }])
    }
  }
  return [...groups].flatMap(([id, all]) => {
    const usual = mostCommon(all.map(({ event }) => `${event.startTime} ${event.endTime}`))
    const occurrences = all.filter(({ event }) => `${event.startTime} ${event.endTime}` === usual)
    const latest = occurrences.at(-1)!
    const count = new Set(occurrences.map(o => o.week.monday)).size
    if (count < minWeeks) return []
    const [startTime, endTime] = usual.split(' ')
    const weekdays = [...new Set(occurrences.map(o => weekday(o.event.date)))].sort((a, b) => a - b)
    const { title } = latest.event
    return [
      {
        id,
        title,
        slot: { weekdays, startTime, endTime },
        weeks: count,
        others: othersIn(latest.event),
        occurrences,
        latest,
      },
    ]
  })
}

const shown = ({ id, title, slot, weeks, others }: Known): Series => ({ id, title, slot, weeks, others })

/** Alerts that come back on a weekday, the most serious and most frequent first. */
function findProblems(weeks: ReadWeek[], minWeeks: number): Found[] {
  const groups = new Map<string, Found['days']>()
  const busy = new Map<number, string[]>()
  for (const week of weeks) {
    for (const day of week.read.baseline.days) {
      if (timedEvents(day.events).length > 0)
        busy.set(weekday(day.date), [...(busy.get(weekday(day.date)) ?? []), day.date])
    }
    for (const change of surfaced(week.read.baseline).values()) {
      if (change.flag.ruleId === 'bad_week_shape') continue
      const key = `${flagKey(change)}|${weekday(change.date)}`
      groups.set(key, [...(groups.get(key) ?? []), { week, change }])
    }
  }
  const critical = (p: Found) => p.days.filter(d => d.change.flag.severity === 'critical').length
  return [...groups]
    .flatMap(([id, days]): Found[] => {
      const on = weekday(days[0].change.date)
      const busyDays = busy.get(on) ?? []
      const dates = days.map(d => d.change.date)
      // Gone from the last two: whatever it was, it is over.
      const lately = busyDays.slice(-2).some(date => dates.includes(date))
      if (days.length < minWeeks || days.length < MOST * busyDays.length || !lately) return []
      const { flag } = days.at(-1)!.change
      return [{ id, key: flagKey({ flag }), weekday: on, flag, dates, of: busyDays.length, days }]
    })
    .sort(
      (a, b) =>
        critical(b) * 2 + b.days.length - (critical(a) * 2 + a.days.length) || a.id.localeCompare(b.id),
    )
}

/**
 * The alerts that come back week after week, each with the one change to a repeating event that would have
 * ended it. Give it the events of several weeks in one list (five or six are enough). Empty when nothing
 * comes back, or the options cannot be used. Never throws.
 */
export function recurringProblems(
  events: CalendarEvent[],
  options: RecurringProblemsOptions = {},
): RecurringProblem[] {
  const { minWeeks = 3, max = 3, keep = [], stepMin = 30 } = options
  if (!Array.isArray(events) || !intIn(minWeeks, 2, 12) || !intIn(max, 1, 10) || !intIn(stepMin, 5, 120))
    return []
  const weeks = splitWeeks(events, options)
  const problems = findProblems(weeks, minWeeks)
  if (problems.length === 0) return []
  const known = findSeries(weeks, minWeeks)

  /** Days analysed once, by what is on them. */
  const readings = new Map<string, WeekAnalysis>()
  const readDays = (list: CalendarEvent[], week: ReadWeek): WeekAnalysis => {
    const key = list
      .map(e => `${e.id} ${e.date} ${e.startTime} ${e.endTime}`)
      .sort()
      .join('|')
    const read = readings.get(key) ?? analyze(list, week.read.copy)
    readings.set(key, read)
    return read
  }

  const without = (series: Known, week: ReadWeek): CalendarEvent[] => {
    const gone = new Set(series.occurrences.filter(o => o.week === week).map(o => o.event.id))
    return week.read.events.filter(e => !gone.has(e.id))
  }

  /** Whether the alert of that day is gone, or less serious. */
  const isGone = ({ change }: Found['days'][number], then: WeekAnalysis): boolean => {
    const left = [...surfaced(then).values()].find(
      c => c.date === change.date && flagKey(c) === flagKey(change),
    )
    return !left || (left.flag.severity === 'warning' && change.flag.severity === 'critical')
  }

  function causesOf(problem: Found): Known[] {
    return known
      .map(series => {
        const settled = problem.days.filter(day => {
          const { week, change } = day
          const own = series.occurrences.filter(o => o.week === week && o.event.date === change.date)
          if (own.length === 0) return false
          // Taking an earlier meeting out would only hide a late evening.
          if (
            change.flag.ruleId === 'late_day_spill' &&
            !own.some(o => change.flag.eventIds.includes(o.event.id))
          )
            return false
          return isGone(day, readDays(onDay(without(series, week), change.date), week))
        }).length
        return { series, settled }
      })
      .filter(({ settled }) => settled >= MOST * problem.days.length)
      .sort((a, b) => b.settled - a.settled || a.series.others - b.series.others)
      .map(({ series }) => series)
  }

  /** Everything that could be done with a series, the least effort first. */
  function editsOf(series: Known, problem: Found): Edit[] {
    const { event, week } = series.latest
    const theirs = event.isOrganizer === false
    const immovable = new Set(week.read.baseline.immovableIds)
    const out: Edit[] = []
    if (theirs && event.isOptional === true && !isPersonalCommitment(event))
      out.push({ kind: 'leave', series, shift: 0, effort: EFFORT.declineOptional })
    if (!canMove({ ...event, isOrganizer: true }, immovable)) return out
    const start = toMinutes(event.startTime)
    const length = durationMinutes(event)
    const everyDay = EFFORT.secondChange * (series.slot.weekdays.length - 1)
    if (!theirs && HELPED_BY_SHORTER.has(problem.flag.ruleId) && !isFocusBlock(event)) {
      for (const cut of CUTS) {
        if (length - cut < SHORTEST_MIN || cut * 3 > length) continue
        const effort =
          everyDay +
          EFFORT.shorten +
          EFFORT.personShorter * peopleIn(series) +
          (EFFORT.quarterHourCut * cut) / 15
        const slot = { startTime: event.startTime, endTime: clock(start + length - cut) }
        out.push({ kind: 'shorten', series, shift: 0, ...slot, effort })
        const later = { startTime: clock(start + cut), endTime: event.endTime }
        out.push({ kind: 'shorten', series, shift: 0, ...later, effort: effort + 1 })
      }
    }
    const { rules, events } = week.read
    const days = weekOf(event.date)
    const from = days.indexOf(event.date)
    // A daily event changes its hour, not its days.
    const shifts = series.slot.weekdays.length > 1 ? [0] : days.map((_, i) => i - from)
    for (const shift of shifts) {
      const date = plusDays(event.date, shift)
      if (shift !== 0 && !rules.workDays.includes(weekday(date))) continue
      if (shift === 0 && ADDED_UP.has(problem.flag.ruleId)) continue
      const day = onDay(events, date).filter(e => e.id !== event.id)
      for (let at = toMinutes(rules.dayStart); at + length <= toMinutes(rules.dayEnd); at += stepMin) {
        if (shift === 0 && at === start) continue
        const to = { date, startTime: clock(at), endTime: clock(at + length) }
        const effort = everyDay + (theirs ? EFFORT.ask : 0) + moveEffort(event, to, day, '')
        out.push({
          kind: theirs ? 'ask' : 'move',
          series,
          shift,
          startTime: to.startTime,
          endTime: to.endTime,
          effort,
        })
      }
    }
    return out.sort((a, b) => a.effort - b.effort)
  }

  /** The week with the change made to every occurrence, or null when it does not fit. */
  function made(edit: Edit, week: ReadWeek): { list: CalendarEvent[]; changes: Change[] } | null {
    const { events: list, baseline, rules, pendingEvents } = week.read
    const own = edit.series.occurrences.filter(o => o.week === week).map(o => o.event)
    let after = edit.kind === 'leave' ? without(edit.series, week) : list
    const changes: Change[] = []
    for (const event of own) {
      const { date, startTime, endTime } = event
      const from = { date, startTime, endTime }
      const base = { eventId: event.id, title: event.title, from, others: othersIn(event) }
      if (edit.kind === 'leave') {
        changes.push({ ...base, kind: 'decline' })
        continue
      }
      const to = { date: plusDays(date, edit.shift), startTime: edit.startTime!, endTime: edit.endTime! }
      const next = fits(event, to, after, baseline, { rules, pendingEvents })
      if (!next) return null
      after = next
      changes.push({ ...base, kind: edit.kind, to })
    }
    return { list: after, changes }
  }

  /** Whether a change to a week settles one of its alerts. */
  const settles = (day: Found['days'][number], then: WeekAnalysis, changes: Change[]): boolean =>
    isGone(day, then) && settledBy(day.change, changes)

  /** The change, made in every week it was in. Null as soon as it cannot be good enough. */
  function replay(edit: Edit, problem: Found): SeriesFix | null {
    const mine = [...new Set(edit.series.occurrences.map(o => o.week))]
    const allowed = Math.floor(mine.length * FEW)
    const needed = Math.max(2, Math.ceil(MOST * problem.days.length))
    let settled = 0
    let clashes = 0
    for (const week of mine) {
      const done = made(edit, week)
      const day = problem.days.find(d => d.week === week)
      if (!done) {
        if (++clashes > allowed) return null
        continue
      }
      const touched = new Set(done.changes.flatMap(c => [c.from.date, c.to?.date ?? c.from.date]))
      const then = readDays(
        done.list.filter(e => touched.has(e.date)),
        week,
      )
      const before = surfaced(week.read.baseline)
      const worse = [...surfaced(then)].some(([key, c]) => {
        if (c.flag.ruleId === 'bad_week_shape') return false
        const old = before.get(key)
        return !old || (old.flag.severity === 'warning' && c.flag.severity === 'critical')
      })
      if (worse) {
        if (++clashes > allowed) return null
      } else if (day && settles(day, then, done.changes)) settled++
    }
    if (settled < needed) return null
    const { slot } = edit.series
    return {
      kind: edit.kind,
      series: shown(edit.series),
      ...(edit.startTime && edit.endTime
        ? {
            to: {
              weekdays: slot.weekdays.map(d => (d + edit.shift + 7) % 7),
              startTime: edit.startTime,
              endTime: edit.endTime,
            },
          }
        : {}),
      replay: { settled, of: problem.days.length, clashes },
      effort: edit.effort,
    }
  }

  /** Series a fix already changes. A second change to the same one would contradict the first. */
  const changed = new Set<string>()

  const worth = ({ replay: r, effort }: SeriesFix): number =>
    r.settled * WEEK_SETTLED - r.clashes * WEEK_CLASHES - effort

  function fixesFor(problem: Found, causes: Known[]): Array<{ fix: SeriesFix; edit: Edit }> {
    const found: Array<{ fix: SeriesFix; edit: Edit }> = []
    /** Settled in every week without a clash: a later hour that day would only ask more. */
    const perfect = new Set<string>()
    let budget = BUDGET
    const edits = causes
      .filter(series => !keep.includes(series.id) && !changed.has(series.id))
      .flatMap(series => editsOf(series, problem))
      .sort((a, b) => a.effort - b.effort)
    for (const edit of edits) {
      if (budget <= 0) break
      const key = `${edit.series.id} ${edit.kind} ${edit.shift}`
      if (perfect.has(key)) continue
      // Most new times fail in the latest week already, and that costs next to nothing to see.
      if (made(edit, edit.series.latest.week)) budget--
      const fix = replay(edit, problem)
      if (!fix) continue
      found.push({ fix, edit })
      if (fix.replay.settled === fix.replay.of && fix.replay.clashes === 0) perfect.add(key)
    }
    // What is in the person's own hands comes first: nobody is asked for what they can do themselves.
    const own = found.filter(({ fix }) => fix.kind !== 'ask')
    return (own.length > 0 ? own : found).sort((a, b) => worth(b.fix) - worth(a.fix))
  }

  const out: RecurringProblem[] = []
  const answered = new Set<Found>()
  for (const problem of problems) {
    if (out.length >= Math.max(max, LOOKED_INTO)) break
    if (answered.has(problem)) continue
    answered.add(problem)
    const causes = causesOf(problem)
    // One daily meeting can be behind the same alert on four days: that is one problem, with one fix. So a fix
    // is worth more for each other problem it settles.
    const rest = problems.filter(other => !answered.has(other))
    const fixes = fixesFor(problem, causes)
      .slice(0, COMPARED)
      .map(({ fix, edit }) => {
        const also = rest.filter(other => replay(edit, other) !== null)
        return { fix, also, value: worth(fix) + also.reduce((n, o) => n + WEEK_SETTLED * o.days.length, 0) }
      })
      .sort((a, b) => b.value - a.value)
    const best = fixes.at(0)
    const alternatives: SeriesFix[] = []
    for (const { fix } of fixes.slice(1)) {
      const taken = [best!.fix, ...alternatives]
      if (
        alternatives.length < ALTERNATIVES &&
        !taken.some(o => o.kind === fix.kind && o.series.id === fix.series.id)
      )
        alternatives.push(fix)
    }
    const also = best?.also ?? []
    if (best) changed.add(best.fix.series.id)
    also.forEach(other => answered.add(other))
    const facts = ({ id, weekday, flag, dates, of }: Found) => ({ id, weekday, flag, dates, of })
    out.push({
      ...facts(problem),
      causes: causes.map(shown),
      regulars: known
        .filter(
          s =>
            problem.days.filter(d => s.occurrences.some(o => o.event.date === d.change.date)).length >=
            MOST * problem.days.length,
        )
        .map(shown),
      fix: best?.fix ?? null,
      alternatives,
      alsoSettles: also.map(facts),
      held: best
        ? []
        : causes.map(series => ({
            series: shown(series),
            why: keep.includes(series.id)
              ? 'kept'
              : changed.has(series.id)
                ? 'not_enough'
                : whyHeld(series.latest.event, new Set(series.latest.week.read.baseline.immovableIds), ''),
          })),
    })
  }
  // What can be ended comes before what can only be known.
  return out.sort((a, b) => Number(b.fix !== null) - Number(a.fix !== null)).slice(0, max)
}

function peopleIn(series: Known): number {
  return Math.min(series.others, 8)
}
