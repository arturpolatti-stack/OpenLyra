import { describe, expect, it } from 'vitest'
import { baselineDecisionAccuracy, evaluateWeeks, naiveLoadSpeaks, toEvents } from './evaluateWeeks'
import { WEEKS_3 } from './weeks3'

/**
 * Weeks the engine does not get right, and why (see weeks.eval.test.ts).
 */
const KNOWN_MISSES: Record<string, string> = {
  'c-weekend-long':
    'label: five hours of workshop on a Saturday is a saturated day as well as weekend work; meeting_saturation (critical) is a defensible headline over the week-shape warning',
}

/* eslint-disable no-console -- the report is the point of this test when EVAL_REPORT is set */
declare const process: { env: Record<string, string | undefined> }

describe('week benchmark, batch 3', () => {
  it('gets the same weeks wrong as the ones listed, no more and no fewer', () => {
    const wrong = evaluateWeeks(WEEKS_3)
      .outcomes.filter(o => o.verdict !== 'correct')
      .map(o => o.week.id)
    expect(wrong.sort()).toEqual(Object.keys(KNOWN_MISSES).sort())
  })

  it('reads every event line and has unique ids', () => {
    for (const w of WEEKS_3) expect(() => toEvents(w), w.id).not.toThrow()
    expect(new Set(WEEKS_3.map(w => w.id)).size).toBe(WEEKS_3.length)
  })

  it('prints the report on demand', () => {
    if (!process.env.EVAL_REPORT) return
    const r = evaluateWeeks(WEEKS_3)
    const pct = (n: number) => `${(n * 100).toFixed(0)}%`
    const speak = WEEKS_3.filter(w => w.expected.speak).length
    console.log(
      `\nweeks: ${r.total} (speak ${speak}, silent ${r.total - speak})  ${JSON.stringify(r.counts)}`,
    )
    console.log(
      `correct: ${r.counts.correct}/${r.total}  headline: ${pct(r.headlineAccuracy)}  decision: ${pct(r.decisionAccuracy)}`,
    )
    console.log(`  baseline always silent: ${pct(baselineDecisionAccuracy(() => false, WEEKS_3))}`)
    console.log(`  baseline naive load:    ${pct(baselineDecisionAccuracy(naiveLoadSpeaks, WEEKS_3))}`)
    for (const o of r.outcomes.filter(o => o.verdict !== 'correct')) {
      const want = o.week.expected.speak
        ? `${o.week.expected.rules.join('|')}${o.week.expected.day ? ' @' + o.week.expected.day : ''}`
        : 'silence'
      console.log(
        `  ${o.verdict.padEnd(11)} ${o.week.id.padEnd(24)} want ${want}; got ${o.spoke ? `${o.rule} (${o.confidence}) ${o.date}` : 'silence'}`,
      )
    }
  })
})
