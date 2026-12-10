import { describe, expect, it } from 'vitest'
import { baselineDecisionAccuracy, evaluateWeeks, naiveLoadSpeaks, toEvents } from './evaluateWeeks'
import { WEEKS } from './weeks'

/* eslint-disable no-console -- the report is the point of this test when EVAL_REPORT is set */
declare const process: { env: Record<string, string | undefined> }

/**
 * Weeks the engine does not get right, and why. Same idea as the classifier's
 * KNOWN_MISSES: the failure stays visible, and the test fails both when a new
 * week goes wrong and when a listed one starts passing (so the list is kept true).
 * `engine` = the engine is wrong; `label` = the label is contestable.
 */
const KNOWN_MISSES: Record<string, string> = {
  'quiet-lunches':
    'engine: a lunch is counted as load that needs a gap around it, so a healthy day gets "no room to breathe"',
  'focus-overrun':
    'engine: a meeting on top of a focus block is read as a 0-minute gap (recovery), not as the focus block being overrun',
  'focus-eroded': 'engine: same overlap-as-zero-gap reading as focus-overrun, on three days',
  'quiet-travel-with-time':
    'label: "Client review" + "Partner review" are two stakeholder meetings, so stacked_stakes is defensible; the titles confound the travel-time point',
  'late-friday':
    'label: two calls back to back at 9pm; "no gap" is true and late_day_spill is flagged too, only not as the headline',
  'late-all-week':
    "label: meetings end at 19:30, which is under the engine's late-day threshold; the recovery warning is what it can defend",
}

describe('week benchmark', () => {
  it('reads every event line', () => {
    for (const w of WEEKS) expect(() => toEvents(w), w.id).not.toThrow()
  })

  it('has unique ids', () => {
    expect(new Set(WEEKS.map(w => w.id)).size).toBe(WEEKS.length)
  })

  it('gets the same weeks wrong as the ones listed, no more and no fewer', () => {
    const wrong = evaluateWeeks()
      .outcomes.filter(o => o.verdict !== 'correct')
      .map(o => o.week.id)
    expect(wrong.sort()).toEqual(Object.keys(KNOWN_MISSES).sort())
  })

  it('beats a simple load rule at deciding when to speak', () => {
    const r = evaluateWeeks()
    expect(r.decisionAccuracy).toBeGreaterThan(baselineDecisionAccuracy(naiveLoadSpeaks))
    expect(r.counts.missed).toBe(0)
  })

  it('prints the report on demand', () => {
    if (!process.env.EVAL_REPORT) return
    const r = evaluateWeeks()
    const pct = (n: number) => `${(n * 100).toFixed(0)}%`
    console.log(`\nweeks: ${r.total}  correct: ${r.counts.correct}  ${JSON.stringify(r.counts)}`)
    console.log(`headline accuracy (weeks that should speak): ${pct(r.headlineAccuracy)}`)
    console.log(`speak/silent decision: ${pct(r.decisionAccuracy)}`)
    console.log(`  baseline always silent: ${pct(baselineDecisionAccuracy(() => false))}`)
    console.log(`  baseline naive load:    ${pct(baselineDecisionAccuracy(naiveLoadSpeaks))}`)
    for (const o of r.outcomes.filter(o => o.verdict !== 'correct')) {
      const want = o.week.expected.speak
        ? `${o.week.expected.rules.join('|')}${o.week.expected.day ? ' @' + o.week.expected.day : ''}`
        : 'silence'
      console.log(
        `  ${o.verdict.padEnd(11)} ${o.week.id.padEnd(22)} want ${want}; got ${o.spoke ? `${o.rule} (${o.confidence}) ${o.date}` : 'silence'}`,
      )
    }
  })
})
