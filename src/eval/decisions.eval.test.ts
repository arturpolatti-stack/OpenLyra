import { beforeEach, describe, expect, it } from 'vitest'
import { decide, type ChangeKind, type Option } from '../decide'
import { analyzeWeek } from '../rulesEngine'
import { createMemoryStorage, setStorage } from '../storage'
import type { CalendarEvent, Severity, WeekAnalysis } from '../types'
import { DECISIONS_4, eventsOf, type DecisionCase } from './decisions4'
import { DECISIONS_5 } from './decisions5'
import { toEvents } from './evaluateWeeks'
import { WEEKS } from './weeks'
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
