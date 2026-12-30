/**
 * "What would put this week right?"
 *
 * `decide` answers one alert. A bad week has several, and answering them one by one asks too much: the move
 * that settles Tuesday may land on Thursday's problem, and one change can settle two days. `planWeek` looks at
 * all of them together and returns the few changes that are worth making, in the order to make them.
 *
 *  - Each step is an option of `decide` on the week as the steps before it leave it, so every step holds by
 *    itself: it creates no alert, and stopping half way leaves the week better than it was.
 *  - A few plans are kept side by side (a small beam), because the best first step is not always the one for
 *    the most serious alert.
 *  - A step has to be worth what it asks of people. An alert that would cost more than it is worth stays, and
 *    `left` says so, with the change that was not worth making.
 *  - No event is changed twice, and a step that later ones made unnecessary is taken out.
 *
 * Read-only: it changes nothing in a calendar.
 */

import {
  decide,
  settledBy,
  type Change,
  type ChangeKind,
  type Decision,
  type DecideOptions,
  type Held,
  type Option,
  type Reason,
} from './decide'
import { fits, intIn, NOT_BEFORE_RE } from './suggestMoves'
import type { CalendarEvent, RuleId, Severity, WeekAnalysis } from './types'
import { analyze, diffFlags, prepare, surfaced, type FlagChange } from './whatIf'

export interface WeekPlanStep extends Change {
  /** The alert this step was made for. Two steps in a row can share one. */
  for: { ruleId: RuleId; date: string }
  reasons: Reason[]
}

/** An alert the plan does not clear. */
export interface LeftAlert extends FlagChange {
  /** `costly`: `option` would settle it, but asks more of people than it is worth. `held`: nothing clears it, and `held` says why. `limit`: `option` would settle it, with more changes than were allowed. */
  why: 'costly' | 'held' | 'limit'
  option?: Option
  held: Held[]
}

export interface WeekPlan {
  /** In the order to make them. Empty when nothing is worth changing. */
  steps: WeekPlanStep[]
  /** Alerts that go away or become less serious. */
  clearedFlags: FlagChange[]
  /** What stays. */
  left: LeftAlert[]
  /** Alerts in the week, before and after. */
  alerts: { before: number; after: number }
}

export interface PlanWeekOptions extends Omit<DecideOptions, 'about' | 'maxAlternatives' | 'maxChanges'> {
  /** At most this many changes in all (1 to 6, default 4). */
  maxChanges?: number
}

/** What settling an alert is worth, in the points of effort it may cost. */
export const WORTH: Record<Severity, number> = { critical: 40, warning: 24 }

/** What the person can do alone. Asking somebody else is not a step: it waits for an answer. */
const OWN: readonly ChangeKind[] = ['move', 'shorten', 'decline']
const BEAM = 2
/** Weeks that are looked at for a next step. */
const BUDGET = 14
const DAY_START = 'T00:00'

interface State {
  week: CalendarEvent[]
  steps: WeekPlanStep[]
  effort: number
  worth: number
  /** Alerts nothing could be done about, which the steps since then did not touch. */
  hopeless: ReadonlySet<string>
}

const net = (s: Pick<State, 'worth' | 'effort'>): number => s.worth - s.effort

const make = (week: CalendarEvent[], change: Change): CalendarEvent[] =>
  change.to
    ? week.map(e => (e.id === change.eventId ? { ...e, ...change.to } : e))
    : week.filter(e => e.id !== change.eventId)

const nameOf = ({ flag, date }: FlagChange): string => `${flag.ruleId} ${date}`

const signature = (steps: readonly Change[]): string =>
  steps
    .map(c => `${c.eventId} ${c.kind} ${c.to?.date} ${c.to?.startTime} ${c.to?.endTime}`)
    .sort()
    .join('|')

/**
 * The few changes that settle most of the week's alerts. `null` when the week has none, or the options cannot
 * be used. Never throws.
 */
export function planWeek(week: CalendarEvent[], options: PlanWeekOptions = {}): WeekPlan | null {
  const { maxChanges = 4, notBefore = '', kinds = OWN, keep = [], ...rest } = options
  if (!intIn(maxChanges, 1, 6) || (notBefore !== '' && !NOT_BEFORE_RE.test(notBefore))) return null
  const step = rest.stepMin ?? 30
  if (!intIn(step, 5, 120)) return null

  const read = (list: CalendarEvent[]) => {
    const { events, copy, pendingEvents, rules, baseline } = prepare(list, options)
    return { events, copy, pendingEvents, rules, baseline, alerts: [...surfaced(baseline).values()] }
  }
  const start = read(week)
  if (start.alerts.length === 0) return null

  const today = notBefore.slice(0, 10)
  /** A day that is over has nothing left to decide. */
  const open = ({ flag, date }: FlagChange): boolean =>
    flag.ruleId === 'bad_week_shape' || `${date}${DAY_START}` >= `${today}${today && DAY_START}`
  /** What the steps settled, alert by alert, from the week as it was to the week as it is now. */
  const settled = (now: WeekAnalysis, steps: Change[]) => {
    const after = surfaced(now)
    return [...surfaced(start.baseline)]
      .filter(([, alert]) => open(alert) && settledBy(alert, steps))
      .map(([key, alert]) => {
        const left = after.get(key)
        return { alert, worth: WORTH[alert.flag.severity] - (left ? WORTH[left.flag.severity] : 0) }
      })
      .filter(({ worth }) => worth > 0)
  }
  const worthOf = (now: WeekAnalysis, steps: Change[]): number =>
    settled(now, steps).reduce((sum, { worth }) => sum + worth, 0)

  const answers = new Map<string, Decision | null>()
  const ask = (state: Pick<State, 'week' | 'steps'>, alert: FlagChange, room: number): Decision | null => {
    const changes = Math.min(room, 2)
    const key = `${alert.flag.ruleId} ${alert.date} ${changes} ${signature(state.steps)}`
    const known = answers.get(key)
    if (known !== undefined) return known
    const decision = decide(state.week, {
      ...rest,
      notBefore,
      kinds: kinds.filter(k => k !== 'ask'),
      about: { ruleId: alert.flag.ruleId, date: alert.date },
      keep: [...keep, ...state.steps.map(s => s.eventId)],
      maxChanges: changes,
      maxAlternatives: 1,
    })
    answers.set(key, decision)
    return decision
  }

  let best: State = { week, steps: [], effort: 0, worth: 0, hopeless: new Set() }
  let beam = [best]
  let budget = BUDGET
  const seen = new Set<string>()
  while (beam.length > 0 && budget > 0) {
    const next: State[] = []
    for (const state of beam) {
      const room = maxChanges - state.steps.length
      if (room === 0 || budget <= 0) continue
      budget--
      const hopeless = new Set(state.hopeless)
      const found: Array<{ alert: FlagChange; option: Option }> = []
      for (const alert of read(state.week).alerts) {
        if (!open(alert) || hopeless.has(nameOf(alert))) continue
        const decision = ask(state, alert, room)
        const options = [decision?.best, ...(decision?.alternatives ?? [])].filter(
          (o): o is Option => !!o && o.effect !== 'eases',
        )
        if (options.length === 0) hopeless.add(nameOf(alert))
        found.push(...options.map(option => ({ alert, option })))
      }
      for (const { alert, option } of found) {
        const changed = option.changes.reduce(make, state.week)
        // The effort in an option has the other alerts it solves taken off; here they are counted as worth.
        const effort = state.effort + option.effort + option.relief
        const steps = [
          ...state.steps,
          ...option.changes.map(c => ({
            ...c,
            for: { ruleId: alert.flag.ruleId, date: alert.date },
            reasons: option.reasons.filter(r => r !== 'solves_more'),
          })),
        ]
        const key = signature(steps)
        if (seen.has(key)) continue
        seen.add(key)
        const touched = new Set(option.changes.flatMap(c => [c.from.date, c.to?.date]))
        const candidate: State = {
          week: changed,
          steps,
          effort,
          worth: worthOf(read(changed).baseline, steps),
          hopeless: new Set([...hopeless].filter(name => ![...touched].some(d => d && name.endsWith(d)))),
        }
        if (net(candidate) > net(state)) next.push(candidate)
      }
    }
    beam = next.sort((a, b) => net(b) - net(a) || a.steps.length - b.steps.length).slice(0, BEAM)
    if (beam.length > 0 && net(beam[0]) > net(best)) best = beam[0]
  }

  // ── Take out what the later steps made unnecessary ──
  const holds = (steps: WeekPlanStep[]): CalendarEvent[] | null => {
    let list = week
    for (const s of steps) {
      const now = read(list)
      const event = now.events.find(e => e.id === s.eventId)
      if (!event || (s.to && !fits(event, s.to, now.events, now.baseline, now))) return null
      const after = make(list, s)
      if (diffFlags(now.baseline, analyze(read(after).events, now.copy)).newFlags.length > 0) return null
      list = after
    }
    return list
  }
  let steps = best.steps
  let final = best.week
  for (let i = steps.length - 1; i >= 0 && steps.length > 1; i--) {
    const without = steps.filter((_, at) => at !== i)
    const list = holds(without)
    if (!list || worthOf(read(list).baseline, without) < best.worth) continue
    steps = without
    final = list
  }

  const end = read(final)
  const left = end.alerts.filter(open).map((alert): LeftAlert => {
    const decision = ask({ week: final, steps }, alert, 2)
    const option = decision?.best
    if (!option || option.effect !== 'clears') return { ...alert, why: 'held', held: decision?.held ?? [] }
    const fitsIn = steps.length + option.changes.length <= maxChanges
    return { ...alert, why: fitsIn ? 'costly' : 'limit', option, held: [] }
  })
  return {
    steps,
    clearedFlags: settled(end.baseline, steps).map(({ alert }) => alert),
    left,
    alerts: { before: start.alerts.filter(open).length, after: left.length },
  }
}
