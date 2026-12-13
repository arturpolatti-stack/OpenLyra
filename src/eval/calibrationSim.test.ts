/* eslint-disable no-console -- EVAL_REPORT=1 prints the grid */
import { beforeEach, describe, expect, it } from 'vitest'
import { QUIET_AFTER, CALIBRATION_WINDOW_DAYS, getQuietedRules, recordInsightFeedback } from '../calibration'
import { createMemoryStorage, setStorage } from '../storage'
import {
  isQuieted,
  mulberry32,
  runCell,
  runGrid,
  runShareComparison,
  weeksUntilQuiet,
  PEOPLE,
  HORIZON_WEEKS,
} from './calibrationSim'

declare const process: { env: Record<string, string | undefined> }

const DAY_MS = 86_400_000
const real = { quietAfter: QUIET_AFTER, windowDays: CALIBRATION_WINDOW_DAYS }

beforeEach(() => setStorage(createMemoryStorage()))

describe('calibration simulation', () => {
  it('uses the same rule as the real calibration', () => {
    const rand = mulberry32(7)
    for (let trial = 0; trial < 200; trial++) {
      setStorage(createMemoryStorage())
      const base = 1_800_000_000_000
      const answers: { ts: number; notUseful: boolean }[] = []
      const n = 1 + Math.floor(rand() * 12)
      for (let i = 0; i < n; i++) {
        const ts = base + Math.floor(rand() * 150) * DAY_MS
        const notUseful = rand() < 0.6
        answers.push({ ts, notUseful })
      }
      answers.sort((a, b) => a.ts - b.ts)
      for (const a of answers)
        recordInsightFeedback('late_day_spill', a.notUseful ? 'not_useful' : 'useful', a.ts)
      const now = base + 150 * DAY_MS
      expect(isQuieted(answers, now, real)).toBe(getQuietedRules(now).has('late_day_spill'))
    }
  })

  it('is reproducible for a seed', () => {
    const p = { answerRate: 0.5, notUsefulRate: 0.7 }
    expect(weeksUntilQuiet(p, real, 52, mulberry32(3))).toBe(weeksUntilQuiet(p, real, 52, mulberry32(3)))
  })

  it('quiets someone who always says "not useful" after exactly QUIET_AFTER answers', () => {
    expect(weeksUntilQuiet({ answerRate: 1, notUsefulRate: 1 }, real, 52, mulberry32(1))).toBe(QUIET_AFTER)
  })

  it('never quiets someone who always says "useful"', () => {
    expect(weeksUntilQuiet({ answerRate: 1, notUsefulRate: 0 }, real, 52, mulberry32(1))).toBeNull()
  })

  it('report', () => {
    if (!process.env.EVAL_REPORT) return
    const cells = runGrid()
    console.log(
      `\n${PEOPLE} simulated people per cell, ${HORIZON_WEEKS} weeks, window ${CALIBRATION_WINDOW_DAYS} days`,
    )
    console.log('answer%  notUseful%  N   quieted%  medianWeeks')
    for (const c of cells)
      console.log(
        `${String(c.person.answerRate * 100).padStart(6)}  ${String(c.person.notUsefulRate * 100).padStart(9)}  ${c.policy.quietAfter}   ${(c.quietedShare * 100).toFixed(1).padStart(7)}  ${c.medianWeeks ?? '-'}`,
      )
  })

  it('report: engine rule against a minimum share of "not useful"', () => {
    if (!process.env.EVAL_REPORT) return
    console.log('\nanswer%  notUseful%  engine quieted%  +75% share quieted%  (median weeks)')
    for (const { current: a, withShare: b } of runShareComparison())
      console.log(
        `${String(a.person.answerRate * 100).padStart(6)}  ${String(a.person.notUsefulRate * 100).padStart(9)}  ${(a.quietedShare * 100).toFixed(1).padStart(14)}  ${(b.quietedShare * 100).toFixed(1).padStart(18)}  (${a.medianWeeks ?? '-'} vs ${b.medianWeeks ?? '-'})`,
      )
  })

  it('a share condition never quiets anyone the engine rule would not', () => {
    const rand = mulberry32(11)
    const now = 100 * DAY_MS
    for (let i = 0; i < 300; i++) {
      const answers = Array.from({ length: 1 + Math.floor(rand() * 10) }, () => ({
        ts: Math.floor(rand() * 100) * DAY_MS,
        notUseful: rand() < 0.6,
      }))
      if (isQuieted(answers, now, { ...real, minShare: 0.75 }))
        expect(isQuieted(answers, now, real)).toBe(true)
    }
  })

  it('cell helper returns a share between 0 and 1', () => {
    const c = runCell({ answerRate: 1, notUsefulRate: 0.5 }, real, { people: 200, weeks: 52, seed: 2 })
    expect(c.quietedShare).toBeGreaterThanOrEqual(0)
    expect(c.quietedShare).toBeLessThanOrEqual(1)
  })
})
