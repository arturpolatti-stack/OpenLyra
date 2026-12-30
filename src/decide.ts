/**
 * "What should I do about it?"
 *
 * `suggestMoves` knows one verb. A person has more: move their own event, make it shorter, decline an
 * invite that is optional, or ask whoever runs a meeting for another time. `decide` tries all of them on
 * the events behind an alert, analyses the whole week again for each, and ranks what is left by how much it
 * solves and then by how much it asks of the person and of others.
 *
 *  - The effect is measured, not assumed: every option says what it does to the alert and carries the
 *    number behind it (9 h of meetings become 7 h).
 *  - `effort` is a plain sum of named costs (see EFFORT), so the order can be explained and tested.
 *  - Two changes are only proposed when they solve what one cannot, or help where no single one does.
 *  - When nothing solves it, `held` says what stands in the way, event by event.
 *  - The person's past answers (`changeMemory`) shift the order. They never hide an alert.
 *
 * Read-only: it changes nothing in a calendar and answers no invite.
 */

import { changeBias } from './changeMemory'
import { DEPARTURE_KEYWORDS } from './keywords'
import {
  ADDED_UP,
  behind,
  canMove,
  clock,
  DAY_MS,
  fits,
  intIn,
  isHeadline,
  LONG_RUN_MIN,
  longestRun,
  onDay,
  othersIn,
  remainingOn,
  slotOf,
  usable,
  weekday,
  weekOf,
} from './suggestMoves'
import { hasWholeWord } from './textMatch'
import { durationMinutes, overlapMinutes, timedEvents, toMinutes } from './time'
import type { CalendarEvent, Flag, RuleId, WeekAnalysis } from './types'
import {
  isFocusBlock,
  isFreeBlock,
  isMeeting,
  isPersonalCommitment,
  isRestEvent,
  isWorkEvent,
} from './eventPredicates'
import { weekShape, type WeekShapeMeasure } from './rules/badWeekShape'
import { THRESHOLDS } from './thresholds'
import { analyze, diffFlags, prepare, surfaced, type FlagChange, type WhatIfOptions } from './whatIf'

/**
 * `move`: the person's own event, to another time. `shorten`: it ends earlier or starts later.
 * `decline`: an invite marked optional, or answered "maybe". `ask`: somebody else's meeting, so all the
 * person can do is propose the time.
 */
export type ChangeKind = 'move' | 'shorten' | 'decline' | 'ask'

export interface ChangeSlot {
  date: string
  startTime: string
  endTime: string
}

export interface Change {
  kind: ChangeKind
  eventId: string
  title: string
  from: ChangeSlot
  /** Where it goes, or the shorter time. Absent when the invite is declined. */
  to?: ChangeSlot
  /** Other people in the event. */
  others: number
}

export type MeasureName =
  | 'meeting_minutes'
  | 'work_minutes'
  | 'overlap_minutes'
  | 'longest_run'
  | 'longest_pause'
  | 'event_count'
  | 'last_end'
  | WeekShapeMeasure

/** The number behind the alert, before and after. Minutes, or a count for `event_count` and `*_days`; `last_end` is minutes since midnight. */
export interface Measure {
  name: MeasureName
  before: number
  after: number
}

/** Why this one: facts a host can put in a sentence. */
export type Reason =
  'nobody_else' | 'same_day' | 'light_day' | 'optional' | 'not_confirmed' | 'solves_more' | 'like_before'

export interface Option {
  /** In the order to make them. */
  changes: Change[]
  /** `clears`: the alert goes away. `softens`: it becomes less serious. `eases`: it stays, but the number behind it drops clearly. */
  effect: 'clears' | 'softens' | 'eases'
  measure?: Measure
  /** Every alert that goes away or softens. */
  clearedFlags: FlagChange[]
  /** What stays, on the days it touches or about the week. */
  remainingFlags: FlagChange[]
  /** What it asks of people, in points. Only good for comparing options of one decision. */
  effort: number
  /** What was taken off `effort` because other alerts go away too. */
  relief: number
  reasons: Reason[]
}

/** Why an event behind the alert stays as it is. */
export interface Held {
  eventId: string
  title: string
  /** `not_enough`: it could change, but that alone would not solve it. `theirs`: somebody else runs it. `refused`: the person said no to changing it, or undid it. `kept`: the caller asked for it to stay (`keep`). */
  why: 'fixed' | 'personal' | 'started' | 'theirs' | 'no_room' | 'not_enough' | 'refused' | 'kept'
}

export interface Decision {
  about: { ruleId: RuleId; date: string }
  best: Option | null
  /** Different ones, next best first. */
  alternatives: Option[]
  /** Only when nothing clears the alert. */
  held: Held[]
}

export interface DecideOptions extends WhatIfOptions {
  /** The alert to decide about. Default: the week's headline. */
  about?: { ruleId: RuleId; date: string }
  /** Local `YYYY-MM-DDTHH:MM`. Hosts should pass the current time: what has started stays, and nothing goes before it. */
  notBefore?: string
  /** What may be proposed. Default: everything. A host that cannot answer invites leaves out `decline`. */
  kinds?: readonly ChangeKind[]
  /** Ids of events to leave exactly as they are. */
  keep?: readonly string[]
  /** At most this many changes in one option (1 or 2, default 2). */
  maxChanges?: number
  /** At most this many options besides the best (0 to 5, default 2). */
  maxAlternatives?: number
  /** Candidate start times every this many minutes (5 to 120, default 30). */
  stepMin?: number
  /** For the age of past answers. Default: the clock. */
  now?: number
}

/** What each thing asks of people, in points. Starting values, meant to be tuned on real answers. */
export const EFFORT = {
  move: 4,
  shorten: 3,
  declineOptional: 3,
  declineMaybe: 6,
  /** On top of a move: it depends on somebody else saying yes. */
  ask: 10,
  /** For each other person who has to change their day, up to eight. */
  person: 3,
  personShorter: 2,
  external: 2,
  otherDay: 6,
  /** Other people hear of the new time less than a day before it. */
  shortNotice: 8,
  eachDayFurther: 1,
  hourOfShift: 0.5,
  beforeNine: 2,
  afterSix: 3,
  overLunch: 1.5,
  /** The new time touches the event before or after it. */
  noGap: 1.5,
  /** For each hour of work over five that the new day ends up with. */
  hourOnBusyDay: 2,
  quarterHourCut: 1,
  secondChange: 3,
  /** Taken off for each other alert that goes away too. */
  warningSolved: 3,
  criticalSolved: 6,
} as const

const MAX_PEOPLE = 8
/** The most that solving other alerts can take off an option. */
const MAX_RELIEF = 12
export const CUTS = [15, 30]
export const SHORTEST_MIN = 30
const LIGHT_DAY_MIN = 3 * 60
/** Weeks analysed before settling for what was found. */
const SINGLES_BUDGET = 120
const PAIRS_BUDGET = 160
/** About the whole week there is no single day to check first, so each pair costs a full analysis. */
const WEEK_PAIRS_BUDGET = 80
const PLACES_PER_STEP = 2

/** A shorter event only counts where time between events is the problem. Elsewhere it would shave a total to just under a limit. */
export const HELPED_BY_SHORTER: ReadonlySet<RuleId> = new Set([
  'insufficient_recovery',
  'impossible_transition',
  'protected_work_collapse',
  'deceptive_safety',
  'false_slack',
  'overcommitment',
])

type About = Pick<WeekAnalysis['insight'], 'ruleId' | 'affectedDate'>

interface Attempt {
  event: CalendarEvent
  change: Change
  effort: number
  learned: number
}

/** The longest time between two events of work. */
function longestPause(day: CalendarEvent[]): number {
  let longest = 0
  let end: number | null = null
  for (const e of timedEvents(day).filter(e => !isRestEvent(e))) {
    if (end !== null) longest = Math.max(longest, toMinutes(e.startTime) - end)
    end = Math.max(end ?? 0, toMinutes(e.endTime))
  }
  return longest
}

/** The number the alert is about, on these events. */
function measureOf(
  about: About,
  flag: Flag | undefined,
  events: CalendarEvent[],
  then: WeekAnalysis,
): Measure | null {
  const day = timedEvents(onDay(events, about.affectedDate))
  const total = (keep: (e: CalendarEvent) => boolean) =>
    day.filter(keep).reduce((sum, e) => sum + durationMinutes(e), 0)
  const at = (name: MeasureName, value: number): Measure => ({ name, before: value, after: value })
  switch (about.ruleId) {
    case 'meeting_saturation':
      return at('meeting_minutes', total(isMeeting))
    case 'overcommitment':
      return flag?.kind === 'double_booking'
        ? at('overlap_minutes', overlapMinutes(day.filter(isWorkEvent)))
        : at('work_minutes', total(isWorkEvent))
    case 'insufficient_recovery':
      // Long run or short pauses: the number is the one that is wrong.
      return longestRun(day) > LONG_RUN_MIN
        ? at('longest_run', longestRun(day))
        : at('longest_pause', longestPause(day))
    case 'fragmentation':
      return at(
        'event_count',
        day.filter(e => !isFreeBlock(e) && e.nature?.class !== 'administrative').length,
      )
    case 'late_day_spill':
      return at('last_end', Math.max(0, ...day.filter(isWorkEvent).map(e => toMinutes(e.endTime))))
    case 'bad_week_shape': {
      const shape = weekShape(then.days)
      const { weekendWorkMin, eveningDays } = THRESHOLDS.weekShape
      const name: WeekShapeMeasure | null =
        flag?.eventIds.length === 0
          ? shape.heavy_days >= 2
            ? 'heavy_days'
            : null
          : shape.weekend_minutes > weekendWorkMin
            ? 'weekend_minutes'
            : shape.evening_days >= eveningDays
              ? 'evening_days'
              : null
      return name && at(name, shape[name])
    }
    default:
      return null
  }
}

const COUNTS: ReadonlySet<MeasureName> = new Set(['event_count', 'heavy_days', 'evening_days'])

/** A drop somebody would notice: 15% of it, and at least an hour or two events (one day of the week). */
function dropsClearly({ name, before, after }: Measure): boolean {
  const least = name === 'event_count' ? 2 : COUNTS.has(name) ? 1 : 60
  return before - after >= least && (name === 'last_end' || after <= before * 0.85)
}

/** Who can do what with an event. Empty when it stays as it is. */
function abilities(e: CalendarEvent, about: About, immovable: ReadonlySet<string>): ChangeKind[] {
  const theirs = e.isOrganizer === false
  const kinds: ChangeKind[] = []
  if (theirs && (e.isOptional === true || e.selfResponseStatus === 'tentative') && !isPersonalCommitment(e))
    kinds.push('decline')
  const free = canMove({ ...e, isOrganizer: true }, immovable)
  if (!free) return kinds
  kinds.push(theirs ? 'ask' : 'move')
  if (!theirs && HELPED_BY_SHORTER.has(about.ruleId) && !isFocusBlock(e)) kinds.push('shorten')
  return kinds
}

export function whyHeld(e: CalendarEvent, immovable: ReadonlySet<string>, notBefore: string): Held['why'] {
  if (`${e.date}T${e.startTime}` < notBefore) return 'started'
  if (isPersonalCommitment(e) || !isWorkEvent(e)) return 'personal'
  if (immovable.has(e.id) || hasWholeWord(e.title.toLowerCase(), DEPARTURE_KEYWORDS)) return 'fixed'
  return e.isOrganizer === false ? 'theirs' : 'no_room'
}

const people = (e: CalendarEvent): number => Math.min(othersIn(e), MAX_PEOPLE)

const externals = (e: CalendarEvent): number =>
  Math.min((e.attendeeDetails ?? []).filter(a => a.isExternal && a.responseStatus !== 'declined').length, 3)

const workOn = (day: CalendarEvent[]): number =>
  timedEvents(day)
    .filter(isWorkEvent)
    .reduce((sum, e) => sum + durationMinutes(e), 0)

/** What a new time asks of the event's people, given the rest of that day. */
export function moveEffort(
  event: CalendarEvent,
  to: ChangeSlot,
  day: CalendarEvent[],
  notBefore: string,
): number {
  const isSoon =
    notBefore !== '' &&
    othersIn(event) > 0 &&
    Date.parse(`${to.date}T${to.startTime}Z`) - Date.parse(`${notBefore.slice(0, 16)}Z`) < DAY_MS
  const start = toMinutes(to.startTime)
  const end = toMinutes(to.endTime)
  const days = Math.abs(Date.parse(to.date) - Date.parse(event.date)) / DAY_MS
  const hours = Math.abs(start - toMinutes(event.startTime)) / 60
  const touches = timedEvents(day).some(
    e =>
      isWorkEvent(e) &&
      (Math.abs(toMinutes(e.endTime) - start) < 10 || Math.abs(toMinutes(e.startTime) - end) < 10),
  )
  const overLunch = Math.min(end, 13.5 * 60) - Math.max(start, 12 * 60) > 30
  return (
    EFFORT.move +
    EFFORT.person * people(event) +
    EFFORT.external * externals(event) +
    (days > 0 ? EFFORT.otherDay + EFFORT.eachDayFurther * (days - 1) : 0) +
    (isSoon ? EFFORT.shortNotice : 0) +
    EFFORT.hourOfShift * hours * (days > 0 ? 0.5 : 1) +
    (start < 9 * 60 ? EFFORT.beforeNine : 0) +
    (end > 18 * 60 ? EFFORT.afterSix : 0) +
    (overLunch ? EFFORT.overLunch : 0) +
    (touches ? EFFORT.noGap : 0) +
    EFFORT.hourOnBusyDay * Math.max(0, (workOn(day) + durationMinutes(event)) / 60 - 5)
  )
}

const solvedPoints = (c: FlagChange): number =>
  c.flag.severity === 'critical' ? EFFORT.criticalSolved : EFFORT.warningSolved

/**
 * Whether these changes are what settled an alert. A rule can fall silent for the wrong reason: one more
 * meeting may leave a gap that reads as a pause, and an emptier afternoon hides a late evening. Only taking
 * something off the day counts, and for a late evening only touching the evening.
 */
export function settledBy({ flag, date }: FlagChange, changes: readonly Change[]): boolean {
  if (flag.ruleId === 'bad_week_shape') return true
  return flag.ruleId === 'late_day_spill'
    ? changes.some(c => flag.eventIds.includes(c.eventId))
    : changes.some(c => c.from.date === date)
}

const usesPlace = (kind: ChangeKind): boolean => kind === 'move' || kind === 'ask'

const EFFECT_ORDER = { clears: 0, softens: 1, eases: 2 } as const

/**
 * What to do about the week's headline, or about another alert named in `about`. `null` when there is no
 * such alert or the options cannot be used. Never throws.
 */
export function decide(week: CalendarEvent[], options: DecideOptions = {}): Decision | null {
  const {
    stepMin: step = 30,
    notBefore = '',
    maxChanges = 2,
    maxAlternatives = 2,
    kinds = ['move', 'shorten', 'decline', 'ask'],
    keep = [],
  } = options
  if (!usable(step, notBefore) || !intIn(maxChanges, 1, 2) || !intIn(maxAlternatives, 0, 5)) return null

  const { copy, events, pendingEvents, rules, baseline } = prepare(week, options)
  if (!options.about && baseline.insight.isAllClear) return null
  const about: About = options.about
    ? { ruleId: options.about.ruleId, affectedDate: options.about.date }
    : baseline.insight
  const alert = [...surfaced(baseline).values()].find(c => isHeadline(c, about))
  if (!alert) return null

  const bias = changeBias(options.now)
  const refused = new Set<string>()
  const immovable = new Set(baseline.immovableIds)
  const aboutTheWeek = about.ruleId === 'bad_week_shape'
  const restless = about.ruleId === 'insufficient_recovery'
  const measureNow = measureOf(about, alert.flag, events, baseline)
  const causes = behind(baseline, about)
  const able = causes
    .filter(e => `${e.date}T${e.startTime}` >= notBefore && !keep.includes(e.id))
    .map(event => ({ event, can: abilities(event, about, immovable).filter(k => kinds.includes(k)) }))
    .filter(({ can }) => can.length > 0)

  /** Everything that could be done with one event in a week, the least effort first. */
  function attempts(event: CalendarEvent, can: ChangeKind[], list: CalendarEvent[]): Attempt[] {
    const out: Attempt[] = []
    const from = slotOf(event)
    const add = (kind: ChangeKind, effort: number, to?: ChangeSlot) => {
      const change: Change = {
        kind,
        eventId: event.id,
        title: event.title,
        from,
        ...(to ? { to } : {}),
        others: othersIn(event),
      }
      const learned = bias(change)
      if (learned === null) refused.add(event.id)
      else out.push({ event, change, learned, effort: effort + learned })
    }
    const start = toMinutes(event.startTime)
    const end = toMinutes(event.endTime)
    if (can.includes('decline'))
      add('decline', event.isOptional === true ? EFFORT.declineOptional : EFFORT.declineMaybe)
    if (can.includes('shorten')) {
      for (const cut of CUTS) {
        const length = end - start
        if (length - cut < SHORTEST_MIN || cut * 3 > length) continue
        const effort =
          EFFORT.shorten + EFFORT.personShorter * people(event) + (EFFORT.quarterHourCut * cut) / 15
        add('shorten', effort, { ...from, endTime: clock(end - cut) })
        const later = { ...from, startTime: clock(start + cut) }
        if (`${later.date}T${later.startTime}` >= notBefore) add('shorten', effort + 1, later)
      }
    }
    const goes = can.find(usesPlace)
    if (goes) {
      const extra = goes === 'ask' ? EFFORT.ask : 0
      const length = durationMinutes(event)
      for (const date of weekOf(event.date)) {
        if (date !== event.date && !rules.workDays.includes(weekday(date))) continue
        if (date === event.date && ADDED_UP.has(about.ruleId)) continue // adds up the same at any hour
        const day = onDay(list, date).filter(e => e.id !== event.id)
        for (let at = toMinutes(rules.dayStart); at + length <= toMinutes(rules.dayEnd); at += step) {
          if ((date === event.date && at === start) || `${date}T${clock(at)}` < notBefore) continue
          const to = { date, startTime: clock(at), endTime: clock(at + length) }
          add(goes, extra + moveEffort(event, to, day, notBefore), to)
        }
      }
    }
    return out.sort((a, b) => a.effort - b.effort)
  }

  const apply = (
    list: CalendarEvent[],
    then: WeekAnalysis,
    { event, change }: Attempt,
  ): CalendarEvent[] | null =>
    change.to
      ? fits(event, change.to, list, then, { rules, pendingEvents })
      : list.filter(e => e.id !== event.id)

  const solved = (list: CalendarEvent[], then: WeekAnalysis): boolean =>
    ![...surfaced(then).values()].some(c => isHeadline(c, about)) &&
    (!restless || longestRun(onDay(list, about.affectedDate)) <= LONG_RUN_MIN)

  /** The alert's own day is far cheaper to analyse than the week, and settles most attempts. */
  const part = (list: CalendarEvent[]) => (aboutTheWeek ? list : onDay(list, about.affectedDate))
  const known = new Map<string, WeekAnalysis>()
  const readPart = (list: CalendarEvent[]): WeekAnalysis => {
    const own = part(list)
    const key = own
      .map(e => `${e.id} ${e.date} ${e.startTime} ${e.endTime}`)
      .sort()
      .join('|')
    const read = known.get(key) ?? analyze(own, copy)
    known.set(key, read)
    return read
  }
  const partBefore = readPart(events)

  type Effect = Option['effect']
  const effectOf = (list: CalendarEvent[], before: WeekAnalysis, then: WeekAnalysis): Effect | null => {
    if (solved(list, then)) return 'clears'
    const measure = measured(list, then)
    // For a day without a pause the rule is content with one gap anywhere: only a shorter run counts.
    if (restless) return measure?.name === 'longest_run' && dropsClearly(measure) ? 'softens' : null
    if (diffFlags(before, then).clearedFlags.some(c => isHeadline(c, about))) return 'softens'
    return measure && dropsClearly(measure) ? 'eases' : null
  }

  const measured = (list: CalendarEvent[], then: WeekAnalysis): Measure | undefined => {
    if (!measureNow) return undefined
    // The week's number is read by name: once the alert is gone, its own rule would not say it.
    if (aboutTheWeek)
      return { ...measureNow, after: weekShape(then.days)[measureNow.name as WeekShapeMeasure] }
    const day = onDay(list, about.affectedDate)
    if (measureNow.name === 'longest_run') return { ...measureNow, after: longestRun(day) }
    if (measureNow.name === 'longest_pause') {
      const after = longestPause(day)
      // One event left has no pause to speak of.
      return after > measureNow.before ? { ...measureNow, after } : undefined
    }
    const after = measureOf(about, alert.flag, list, then)?.after
    return after === undefined ? undefined : { ...measureNow, after }
  }

  function toOption(made: Attempt[], list: CalendarEvent[], then: WeekAnalysis, effect: Effect): Option {
    const { clearedFlags } = diffFlags(baseline, then)
    const changes = made.map(a => a.change)
    const extra = clearedFlags.filter(c => !isHeadline(c, about) && settledBy(c, changes))
    const relief = Math.min(
      extra.reduce((n, c) => n + solvedPoints(c), 0),
      MAX_RELIEF,
    )
    const measure = measured(list, then)
    const goesTo = changes.filter(c => c.to && usesPlace(c.kind))
    const reasons: Reason[] = []
    if (made.every(a => a.event.isOptional === true && a.change.kind === 'decline')) reasons.push('optional')
    if (made.some(a => a.event.isOptional !== true && a.change.kind === 'decline'))
      reasons.push('not_confirmed')
    if (changes.every(c => c.others === 0)) reasons.push('nobody_else')
    if (goesTo.length > 0 && goesTo.every(c => c.to!.date === c.from.date)) reasons.push('same_day')
    if (goesTo.some(c => c.to!.date !== c.from.date && workOn(onDay(events, c.to!.date)) <= LIGHT_DAY_MIN))
      reasons.push('light_day')
    if (extra.length > 0) reasons.push('solves_more')
    if (made.some(a => a.learned <= -2)) reasons.push('like_before')
    return {
      changes,
      effect,
      ...(measure ? { measure } : {}),
      clearedFlags,
      remainingFlags: remainingOn(
        then,
        new Set(changes.flatMap(c => [c.from.date, c.to?.date ?? c.from.date])),
      ),
      effort: made.reduce((n, a) => n + a.effort, 0) + EFFORT.secondChange * (made.length - 1) - relief,
      relief,
      reasons,
    }
  }

  const wanted = 1 + maxAlternatives
  /** What is in the person's own hands comes before what somebody else has to agree to. */
  const asks = (o: Option): number => Number(o.changes.some(c => c.kind === 'ask'))
  const byWorth = (a: Option, b: Option): number =>
    asks(a) - asks(b) ||
    EFFECT_ORDER[a.effect] - EFFECT_ORDER[b.effect] ||
    // Among those that only help, twenty minutes less is worth about one point.
    a.effort - reliefPoints(a) - (b.effort - reliefPoints(b))
  const reliefPoints = ({ effect, measure }: Option): number =>
    effect === 'clears' || !measure || COUNTS.has(measure.name)
      ? 0
      : Math.max(0, measure.before - measure.after) / 20

  // ── One change ──
  const reliefAtMost = Math.min(
    MAX_RELIEF,
    [...surfaced(baseline).values()]
      .filter(c => !isHeadline(c, about))
      .reduce((n, c) => n + solvedPoints(c), 0),
  )
  const found: Option[] = []
  const fitted = new Set<string>()
  /** Already answered for this event, this way, on this day: a later hour would only ask more. */
  const settled = new Set<string>()
  let budget = SINGLES_BUDGET
  const tries = able
    .flatMap(({ event, can }) => attempts(event, can, events))
    .sort((a, b) => Number(a.change.kind === 'ask') - Number(b.change.kind === 'ask') || a.effort - b.effort)
  for (const attempt of tries) {
    if (budget <= 0) break
    const { change } = attempt
    const key = `${change.eventId} ${change.kind} ${change.to?.date}`
    if (settled.has(key)) continue
    const clearing = found.filter(o => o.effect === 'clears' && !asks(o)).sort(byWorth)
    // In order of effort: nothing later can end up ahead of what is already there.
    if (clearing.length >= wanted && attempt.effort - reliefAtMost > clearing[wanted - 1].effort) break
    if (clearing.length >= wanted && change.kind === 'ask') break
    const after = apply(events, baseline, attempt)
    if (!after) continue
    fitted.add(change.eventId)
    const likely = effectOf(after, partBefore, readPart(after))
    if (!likely) {
      // Away from its day, the hour makes no difference to the alert.
      if (!aboutTheWeek && change.to?.date !== about.affectedDate) settled.add(key)
      continue
    }
    if (likely !== 'clears' && clearing.length > 0) continue
    budget--
    const then = analyze(after, copy)
    if (diffFlags(baseline, then).newFlags.length > 0) continue
    const effect = effectOf(after, baseline, then)
    if (!effect) continue
    found.push(toOption([attempt], after, then, effect))
    if (effect === 'clears' || !restless) settled.add(key)
  }

  // ── Two, only when one does not solve it ──
  // Never with an "ask": a plan that waits for somebody else's answer is not a plan yet.
  if (maxChanges > 1 && !found.some(o => o.effect === 'clears' && !asks(o))) {
    budget = aboutTheWeek ? WEEK_PAIRS_BUDGET : PAIRS_BUDGET
    const own = able
      .map(({ event, can }) => ({ event, can: can.filter(k => k !== 'ask') }))
      .filter(({ can }) => can.length > 0)
    const least = new Map(
      own.map(({ event }) => [event.id, tries.find(t => t.event.id === event.id)?.effort ?? 0]),
    )
    const pairs = own
      .flatMap((a, i) => own.slice(i + 1).map(b => [a, b] as const))
      .sort(([a, b], [c, d]) => {
        const sum = (x: typeof a, y: typeof a) => least.get(x.event.id)! + least.get(y.event.id)!
        return sum(a, b) - sum(c, d)
      })
    let solvedPairs = 0
    // Two changes have to solve it, or at least help where no single one does.
    const helps = found.some(o => !asks(o))
    const worthIt = (list: CalendarEvent[], before: WeekAnalysis, then: WeekAnalysis): Effect | null => {
      const effect = effectOf(list, before, then)
      return effect === 'clears' || !helps ? effect : null
    }
    for (const pair of pairs) {
      if (budget <= 0 || solvedPairs >= 2) break
      const without = events.filter(e => !pair.some(p => p.event.id === e.id))
      // If the day is no better without these events at all, nothing done to them helps.
      if (aboutTheWeek) budget--
      if (!worthIt(part(without), partBefore, readPart(without))) continue
      const [first, second] = pair
      let kept = 0
      search: for (const one of attempts(first.event, first.can, events)) {
        if (budget <= 0 || kept >= PLACES_PER_STEP) break
        const midway = apply(events, baseline, one)
        if (!midway) continue
        budget--
        const between = analyze(midway, copy)
        if (diffFlags(baseline, between).newFlags.length > 0) continue
        kept++
        for (const two of attempts(second.event, second.can, midway)) {
          if (budget <= 0) break search
          const after = apply(midway, between, two)
          if (!after || !worthIt(part(after), partBefore, readPart(after))) continue
          budget--
          const then = analyze(after, copy)
          if (diffFlags(between, then).newFlags.length > 0) continue
          const effect = worthIt(after, baseline, then)
          if (!effect) continue
          found.push(toOption([one, two], after, then, effect))
          solvedPairs++
          break search
        }
      }
    }
  }

  const [best = null, ...rest] = found.sort(byWorth)
  const touched = new Set(best?.changes.map(c => c.eventId))
  return {
    about: { ruleId: about.ruleId, date: about.affectedDate },
    best,
    alternatives: rest.slice(0, maxAlternatives),
    held:
      best?.effect === 'clears'
        ? []
        : causes
            .filter(e => !touched.has(e.id) && !isFreeBlock(e))
            .map(e => ({
              eventId: e.id,
              title: e.title,
              why: keep.includes(e.id)
                ? 'kept'
                : refused.has(e.id)
                  ? 'refused'
                  : fitted.has(e.id)
                    ? 'not_enough'
                    : whyHeld(e, immovable, notBefore),
            })),
  }
}
