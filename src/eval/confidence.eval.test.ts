import { describe, expect, it } from 'vitest'
import { accuracyOf, calibrate, type CalibrationReport } from './confidence'
import { CORPUS } from './corpus'
import { HOLDOUT } from './holdout'
import { HOLDOUT2 } from './holdout2'
import { HOLDOUT3 } from './holdout3'
import { HOLDOUT4 } from './holdout4'

/* eslint-disable no-console -- the report is the point of this test when EVAL_REPORT is set */
declare const process: { env: Record<string, string | undefined> }

const corpus = calibrate(CORPUS)
const holdouts = calibrate([...HOLDOUT, ...HOLDOUT2, ...HOLDOUT3, ...HOLDOUT4])

const cell = (r: CalibrationReport, basis: string, confidence: 'high' | 'medium') =>
  r.cells.find(c => c.basis === basis && c.confidence === confidence)
const rate = (c?: { answered: number; right: number }) => (c && c.answered > 0 ? c.right / c.answered : 0)

describe('does the stated confidence match how often the classifier is right?', () => {
  it('prints the table when EVAL_REPORT is set', () => {
    if (!process.env.EVAL_REPORT) return
    for (const [name, r] of [
      ['corpus (tuned on: optimistic)', corpus],
      ['hold-outs 1-4 (read since: regression)', holdouts],
    ] as const) {
      console.log(`\n${name}: ${r.total} titles, ${r.silent} left unclassified`)
      console.table(
        r.cells.map(c => ({
          basis: c.basis,
          said: c.confidence,
          answered: c.answered,
          right: c.right,
          accuracy: `${Math.round((c.right / c.answered) * 100)}%`,
        })),
      )
    }
  })

  // Floors a little under what was measured when this was written (see README). A real improvement
  // passes; a regression, or a change that makes the stated confidence mean less, fails.
  it('"high" is right more often than "medium", on both sets', () => {
    for (const r of [corpus, holdouts]) {
      const high = accuracyOf(r.cells.filter(c => c.confidence === 'high'))
      const medium = accuracyOf(r.cells.filter(c => c.confidence === 'medium'))
      expect(high).toBeGreaterThan(medium)
    }
  })

  it('on titles it was tuned for, "high" is right at least 90% of the time', () => {
    expect(rate(cell(corpus, 'title', 'high'))).toBeGreaterThanOrEqual(0.9)
  })

  it('on hold-out titles, a title-based "high" is right at least 70% of the time', () => {
    const c = cell(holdouts, 'title', 'high')
    expect(c?.answered).toBeGreaterThan(100)
    expect(rate(c)).toBeGreaterThanOrEqual(0.7)
  })

  it('on hold-out titles, a guest-count "medium" guess is right at least 45% of the time', () => {
    const c = cell(holdouts, 'attendees', 'medium')
    expect(c?.answered).toBeGreaterThan(80)
    expect(rate(c)).toBeGreaterThanOrEqual(0.45)
  })

  it('counts silence apart and keeps it large on unfamiliar titles', () => {
    expect(holdouts.silent).toBeGreaterThan(50)
    expect(holdouts.silent + holdouts.cells.reduce((n, c) => n + c.answered, 0)).toBe(holdouts.total)
  })
})
