import { beforeEach, describe, expect, it } from 'vitest'
import { decideInvite } from '../decideInvite'
import { decide, type ChangeKind, type Option } from '../decide'
import { planWeek } from '../planWeek'
import { recurringProblems } from '../recurring'
import { analyzeWeek } from '../rulesEngine'
import { createMemoryStorage, setStorage } from '../storage'
import type { CalendarEvent, Severity, WeekAnalysis } from '../types'
import { DECISIONS_4, eventsOf, type DecisionCase } from './decisions4'
import { DECISIONS_5 } from './decisions5'
import { toEvents } from './evaluateWeeks'
import { INVITES } from './invites'
import { PLANS } from './plans'
import { RECURRING, type RecurringCase } from './recurring'
import { DATES, WEEKS, type Day } from './weeks'
import { WEEKS_2 } from './weeks2'
import { WEEKS_3 } from './weeks3'

const nameOf = (option: Option | null | undefined): string =>
  option ? sorted(option.changes.map(c => `${c.kind}:${c.title}`)) : 'none'
const sorted = (parts: string[]): string => [...parts].sort().join(' + ')

/** Known misses, by what went wrong. A change here is a change in what people are told. */
const MISSES: Record<string, 'spoke' | 'silent' | 'rule' | 'choice'> = {
  // A three-hour solo block on a Saturday with no work word in its title may as well be a match or a book.
  'd-saturday-slides': 'silent',
  // Two high-stakes interviews on one Sunday: the rule about the day outranks the one about the weekend.
  'e-weekend-interviews': 'rule',
}

function judge(week: DecisionCase): 'right' | 'spoke' | 'silent' | 'rule' | 'choice' {
  const events = eventsOf(week)
  const { insight } = analyzeWeek(events)
  const { expected } = week
  if (!expected.speak) return insight.isAllClear ? 'right' : 'spoke'
  if (insight.isAllClear) return 'silent'
  if (!expected.rules.includes(insight.ruleId)) return 'rule'
  const accepted = expected.accept.map(a => sorted(a.split(' + ')))
  const got = nameOf(decide(events)?.best)
  return (accepted.length === 0 ? got === 'none' : accepted.includes(got)) ? 'right' : 'choice'
}

beforeEach(() => setStorage(createMemoryStorage()))

describe.each([
  { name: 'first set', weeks: DECISIONS_4 },
  { name: 'second set', weeks: DECISIONS_5 },
])('decision benchmark, $name', ({ weeks }) => {
  it.each(weeks.map(w => [w.id, w] as const))('%s', (id, week) => {
    expect(judge(week)).toBe(MISSES[id] ?? 'right')
  })

  it('never touches what it must leave alone, in any option', () => {
    for (const week of weeks) {
      if (!week.expected.speak) continue
      const decision = decide(eventsOf(week))
      // Asking somebody else for another time touches nothing until they agree.
      const own = [decision?.best, ...(decision?.alternatives ?? [])]
        .flatMap(o => o?.changes ?? [])
        .filter(c => c.kind !== 'ask')
      for (const title of week.expected.never ?? [])
        expect(
          own.map(c => c.title),
          week.id,
        ).not.toContain(title)
    }
  })
})

const RANK: Record<Severity, number> = { warning: 1, critical: 2 }

/** Its own reading of the alerts, not the function's. */
function alerts(week: WeekAnalysis): Map<string, number> {
  const found = new Map<string, number>()
  const add = (where: string, flags: WeekAnalysis['flags']) => {
    for (const f of flags) {
      if (f.severity === 'warning' && f.confidence === 'low') continue
      const key = `${where} ${f.ruleId}`
      found.set(key, Math.max(found.get(key) ?? 0, RANK[f.severity]))
    }
  }
  for (const d of week.days) add(d.date, d.flags)
  add('week', week.flags)
  return found
}

const make = (events: CalendarEvent[], { changes }: Pick<Option, 'changes'>): CalendarEvent[] =>
  changes.reduce(
    (list, c) =>
      c.to
        ? list.map(e => (e.id === c.eventId ? { ...e, ...c.to } : e))
        : list.filter(e => e.id !== c.eventId),
    events,
  )

describe('every option on every benchmark week', () => {
  const all = [
    ...[...WEEKS, ...WEEKS_2, ...WEEKS_3].map(w => ({ id: w.id, events: toEvents(w) })),
    ...[...DECISIONS_4, ...DECISIONS_5].map(w => ({ id: w.id, events: eventsOf(w) })),
  ]

  it('does what it says, and creates no alert on the way', () => {
    const effects = { clears: 0, softens: 0, eases: 0, none: 0 }
    const kinds = new Set<ChangeKind>()
    for (const { id, events } of all) {
      const before = analyzeWeek(events)
      const decision = decide(events)
      expect(decision === null, id).toBe(before.insight.isAllClear === true)
      if (!decision) continue
      effects[decision.best?.effect ?? 'none']++
      const { ruleId, affectedDate } = before.insight
      const headline = `${ruleId === 'bad_week_shape' ? 'week' : affectedDate} ${ruleId}`

      for (const option of [decision.best, ...decision.alternatives]) {
        if (!option) continue
        let week = events
        for (const change of option.changes) {
          kinds.add(change.kind)
          const known = alerts(analyzeWeek(week))
          week = make(week, { changes: [change] })
          for (const [key, level] of alerts(analyzeWeek(week)))
            expect(level, `${id}: ${nameOf(option)}: ${key}`).toBeLessThanOrEqual(known.get(key) ?? 0)
        }
        const was = alerts(before).get(headline) ?? 0
        const now = alerts(analyzeWeek(week)).get(headline) ?? 0
        if (option.effect === 'clears') expect(now, id).toBe(0)
        else expect(now, id).toBeLessThanOrEqual(was)
        if (option.effect === 'eases') expect(option.measure!.after, id).toBeLessThan(option.measure!.before)
      }
      if (decision.best?.effect !== 'clears') expect(decision.held.length, id).toBeGreaterThan(0)
    }
    expect([...kinds].sort()).toEqual(['ask', 'decline', 'move', 'shorten'])
    // Measured, not a target. See the README.
    expect(effects).toEqual({ clears: 69, softens: 9, eases: 5, none: 9 })
  }, 30_000)
})

/** Both leave a day with alerts about meetings that others run; the labels asked for what cannot be done. */
const PLAN_MISSES = new Set(['p-personal-in-the-middle', 'p-across-town-and-late'])

describe('week-plan benchmark', () => {
  it.each(PLANS.map(w => [w.id, w] as const))('%s', (id, week) => {
    const plan = planWeek(eventsOf(week))
    const left = (plan?.left ?? []).map(a => (a.flag.ruleId === 'bad_week_shape' ? 'week' : a.date))
    const missed = week.expected.clears.filter(d => left.includes(d === 'week' ? d : DATES[d]))
    expect(missed.length > 0).toBe(PLAN_MISSES.has(id))
    expect(plan?.steps.length ?? 0).toBeLessThanOrEqual(week.expected.most)
    for (const title of week.expected.never ?? []) expect(plan?.steps.map(s => s.title)).not.toContain(title)
  })

  it('holds step by step on every benchmark week', () => {
    const all = [
      ...[...WEEKS, ...WEEKS_2, ...WEEKS_3].map(w => ({ id: w.id, events: toEvents(w) })),
      ...[...DECISIONS_4, ...DECISIONS_5, ...PLANS].map(w => ({ id: w.id, events: eventsOf(w) })),
    ]
    const total = { before: 0, after: 0 }
    const several = { weeks: 0, settled: 0 }
    for (const { id, events } of all) {
      const plan = planWeek(events)
      const start = alerts(analyzeWeek(events))
      expect(plan === null, id).toBe(start.size === 0)
      if (!plan) continue
      const ids = plan.steps.map(s => s.eventId)
      expect(new Set(ids).size, id).toBe(ids.length)
      let week = events
      for (const step of plan.steps) {
        const known = alerts(analyzeWeek(week))
        week = make(week, { changes: [step] })
        for (const [key, level] of alerts(analyzeWeek(week)))
          expect(level, `${id}: ${step.title}: ${key}`).toBeLessThanOrEqual(known.get(key) ?? 0)
      }
      total.before += plan.alerts.before
      total.after += plan.alerts.after
      if (plan.alerts.before > 1) {
        several.weeks++
        if (plan.alerts.after === 0) several.settled++
      }
    }
    // Measured, not a target. See the README.
    expect({ total, several }).toEqual({
      total: { before: 227, after: 70 },
      several: { weeks: 56, settled: 28 },
    })
  }, 60_000)
})

describe('invite benchmark', () => {
  it.each(INVITES.map(w => [w.id, w] as const))('%s', (_, week) => {
    const events = eventsOf(week)
    const invite = events.find(e => e.selfResponseStatus === 'needsAction')!
    const decision = decideInvite(events, invite.id)!
    expect(week.accept).toContain(decision.answer)
    if (decision.answer === 'make_room')
      expect(week.room).toEqual(expect.arrayContaining(decision.room!.changes.map(c => c.title)))
  })
})

/** Six weeks in a row, the last one the week the other sets are in. */
function monthOf(month: RecurringCase): CalendarEvent[] {
  return Array.from({ length: 6 }, (_, at) => {
    const lines = Object.fromEntries(
      (Object.keys(DATES) as Day[]).map(day => [
        day,
        [
          ...(month.every[day] ?? []).filter(
            line => !Object.entries(month.skipped ?? {}).some(([t, w]) => line.includes(t) && w.includes(at)),
          ),
          ...(month.only?.[at]?.[day] ?? []),
        ],
      ]),
    )
    return eventsOf({ id: `${month.id}-${at}`, days: lines }).map(e => ({
      ...e,
      date: new Date(Date.parse(`${e.date}T00:00:00Z`) - (5 - at) * 7 * 86_400_000)
        .toISOString()
        .slice(0, 10),
    }))
  }).flat()
}

describe('recurring-problem benchmark', () => {
  const dayOf = (day: Day) => new Date(`${DATES[day]}T00:00:00Z`).getUTCDay()

  it.each(RECURRING.map(m => [m.id, m] as const))('%s', (_, month) => {
    const found = recurringProblems(monthOf(month))
    if (month.expected === 'none') {
      expect(found).toEqual([])
      return
    }
    const { days, fixes, never = [] } = month.expected
    const on = found.flatMap(p => [p.weekday, ...p.alsoSettles.map(a => a.weekday)])
    expect([...new Set(on)].sort()).toEqual(days.map(dayOf).sort())
    const [first] = found
    if (fixes.length === 0) expect(first.fix).toBeNull()
    else expect(fixes).toContain(first.fix && `${first.fix.kind}:${first.fix.series.title}`)
    for (const { fix, alternatives } of found)
      for (const f of [fix, ...alternatives]) expect(never).not.toContain(f?.series.title)
  })
})
