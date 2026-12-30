import { beforeEach, describe, expect, it } from 'vitest'
import { analyzeWeek } from '../rulesEngine'
import { createMemoryStorage, setStorage } from '../storage'
import { suggestMoves, suggestPlan } from '../suggestMoves'
import type { CalendarEvent, Severity, WeekAnalysis } from '../types'
import { toEvents } from './evaluateWeeks'
import { WEEKS } from './weeks'
import { WEEKS_2 } from './weeks2'
import { WEEKS_3 } from './weeks3'

/**
 * Does the move Lyra suggests fix what she warned about? Every suggestion for every benchmark week is
 * made for real and the week analysed again, with its own reading of the alerts, not the function's.
 */
const RANK: Record<Severity, number> = { warning: 1, critical: 2 }

function alerts(week: WeekAnalysis): Map<string, number> {
  const found = new Map<string, number>()
  const add = (where: string, flags: WeekAnalysis['flags']) => {
    for (const f of flags) {
      if (f.severity === 'warning' && f.confidence === 'low') continue
      const key = `${where} ${f.ruleId} ${f.kind ?? ''}`
      found.set(key, Math.max(found.get(key) ?? 0, RANK[f.severity]))
    }
  }
  for (const d of week.days) add(d.date, d.flags)
  add('week', week.flags)
  return found
}

const spoken = [...WEEKS, ...WEEKS_2, ...WEEKS_3]
  .map(w => ({ id: w.id, events: toEvents(w) }))
  .filter(w => {
    setStorage(createMemoryStorage())
    return !analyzeWeek(w.events).insight.isAllClear
  })

const headlineLevel = (before: WeekAnalysis, after: WeekAnalysis): number => {
  const { ruleId, affectedDate } = before.insight
  const where = ruleId === 'bad_week_shape' ? 'week' : affectedDate
  return Math.max(
    0,
    ...[...alerts(after)].filter(([k]) => k.startsWith(`${where} ${ruleId} `)).map(([, v]) => v),
  )
}

beforeEach(() => setStorage(createMemoryStorage()))

describe.each([
  { name: 'on the same day', sameDay: true, clears: 26, softens: 1 },
  { name: 'on any working day', sameDay: false, clears: 29, softens: 9 },
])('suggested moves $name', ({ sameDay, clears, softens }) => {
  const results = spoken.map(w => ({ ...w, moves: suggestMoves(w.events, { sameDay }) }))

  it('do what they say and create no new alert', () => {
    for (const { id, events, moves } of results) {
      const before = analyzeWeek(events)
      for (const move of moves) {
        const moved = events.map((e): CalendarEvent => (e.id === move.eventId ? { ...e, ...move.to } : e))
        const after = analyzeWeek(moved)
        const was = headlineLevel(before, before)
        const now = headlineLevel(before, after)
        if (move.effect === 'clears') expect(now, id).toBe(0)
        // The recovery rule can be satisfied while a long run of work stays: that only counts as softer.
        else if (before.insight.ruleId !== 'insufficient_recovery') expect(now, id).toBeGreaterThan(0)
        expect(now, id).toBeLessThan(was)

        const known = alerts(before)
        for (const [key, level] of alerts(after))
          expect(level, `${id}: ${key}`).toBeLessThanOrEqual(known.get(key) ?? 0)
      }
    }
  })

  // Measured, not a target: a change here is a change in what people are offered. See the README.
  it(`help in ${clears + softens} of the ${spoken.length} weeks with something to say`, () => {
    const count = (effect: string) => results.filter(r => r.moves[0]?.effect === effect).length
    expect({ clears: count('clears'), softens: count('softens') }).toEqual({ clears, softens })
  })
})

describe.each([
  { maxMoves: 2, clears: 36, softens: 4 },
  { maxMoves: 3, clears: 40, softens: 1 },
])('plans of up to $maxMoves moves', ({ maxMoves, clears, softens }) => {
  const plans = spoken.flatMap(w => {
    const plan = suggestPlan(w.events, { maxMoves })
    return plan ? [{ ...w, plan }] : []
  })

  it('solve the problem, and no step on the way creates an alert', () => {
    for (const { id, events, plan } of plans) {
      const before = analyzeWeek(events)
      let week = events
      for (const step of plan.steps) {
        const known = alerts(analyzeWeek(week))
        week = week.map((e): CalendarEvent => (e.id === step.eventId ? { ...e, ...step.to } : e))
        for (const [key, level] of alerts(analyzeWeek(week)))
          expect(level, `${id}: ${key}`).toBeLessThanOrEqual(known.get(key) ?? 0)
      }
      if (plan.effect === 'clears') expect(headlineLevel(before, analyzeWeek(week)), id).toBe(0)
      else expect(plan.steps, id).toHaveLength(1)
    }
  })

  it(`help in ${clears + softens} weeks`, () => {
    const count = (effect: string) => plans.filter(p => p.plan.effect === effect).length
    expect({ clears: count('clears'), softens: count('softens') }).toEqual({ clears, softens })
  })
})
