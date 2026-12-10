import { describe, expect, it } from 'vitest'
import { baselineDecisionAccuracy, evaluateWeeks, naiveLoadSpeaks, toEvents } from './evaluateWeeks'
import { WEEKS_2 } from './weeks2'

/* eslint-disable no-console -- the report is the point of this test when EVAL_REPORT is set */
declare const process: { env: Record<string, string | undefined> }

/**
 * Weeks the engine does not get right, and why (see weeks.eval.test.ts).
 * `engine` = the engine is wrong; `gap` = no rule covers it; `label` = contestable.
 */
const KNOWN_MISSES: Record<string, string> = {
  'b-weekend-work':
    'classifier: "Release working session" is not read as work (no keyword, group of six), and the weekend rule only counts work it has evidence for',
}

describe('week benchmark, batch 2', () => {
  it('gets the same weeks wrong as the ones listed, no more and no fewer', () => {
    const wrong = evaluateWeeks(WEEKS_2)
      .outcomes.filter(o => o.verdict !== 'correct')
      .map(o => o.week.id)
    expect(wrong.sort()).toEqual(Object.keys(KNOWN_MISSES).sort())
  })

  it('reads every event line and has unique ids', () => {
    for (const w of WEEKS_2) expect(() => toEvents(w), w.id).not.toThrow()
    expect(new Set(WEEKS_2.map(w => w.id)).size).toBe(WEEKS_2.length)
  })

  it('prints the report on demand', () => {
    if (!process.env.EVAL_REPORT) return
    const r = evaluateWeeks(WEEKS_2)
    const pct = (n: number) => `${(n * 100).toFixed(0)}%`
    const speak = WEEKS_2.filter(w => w.expected.speak).length
    console.log(
      `\nweeks: ${r.total} (speak ${speak}, silent ${r.total - speak})  ${JSON.stringify(r.counts)}`,
    )
    console.log(
      `correct: ${r.counts.correct}/${r.total}  headline: ${pct(r.headlineAccuracy)}  decision: ${pct(r.decisionAccuracy)}`,
    )
    console.log(`  baseline always silent: ${pct(baselineDecisionAccuracy(() => false, WEEKS_2))}`)
    console.log(`  baseline naive load:    ${pct(baselineDecisionAccuracy(naiveLoadSpeaks, WEEKS_2))}`)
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
