/* eslint-disable no-console -- EVAL_REPORT=1 prints the misses */
import { describe, expect, it } from 'vitest'
import { classifyCorpus } from './evaluate'
import type { CorpusRow } from './corpus'
import { BATCH5_SCORED, BATCH5_UNSCORED, HOLDOUT5 } from './holdout5'

declare const process: { env: Record<string, string | undefined> }

// No attendees and no time in the file: every title gets the same neutral slot.
const rows: CorpusRow[] = HOLDOUT5.map(([, title]) => [title, 0, '10:00-11:00', 'deep-work'])
const outcomes = classifyCorpus(rows)

const scored = HOLDOUT5.map((r, i) => ({ r, o: outcomes[i]! })).filter(({ r }) => r[2] in BATCH5_SCORED)

describe('hold-out batch 5 (first run, classifier unchanged)', () => {
  it('has 100 titles, ten per label', () => {
    expect(HOLDOUT5).toHaveLength(100)
    const labels = new Set(HOLDOUT5.map(r => r[2]))
    expect(labels.size).toBe(10)
    for (const l of labels) expect(HOLDOUT5.filter(r => r[2] === l)).toHaveLength(10)
    expect(new Set(HOLDOUT5.map(r => r[0])).size).toBe(100)
  })

  it('pins the first-run score on the five scored labels', () => {
    const right = scored.filter(({ r, o }) => o.got === BATCH5_SCORED[r[2]!]).length
    const unclassified = scored.filter(({ o }) => o.got === null).length
    const wrong = scored.filter(({ r, o }) => o.got !== null && o.got !== BATCH5_SCORED[r[2]!])
    const confident = wrong.filter(({ o }) => o.confidence === 'high').length
    // Recorded 9 right / 5 wrong / 36 unclassified / 5 confident mistakes of 50.
    // A floor: tighten when the classifier improves, never loosen to land a change.
    expect(right).toBeGreaterThanOrEqual(9)
    expect(wrong.length).toBeLessThanOrEqual(5)
    expect(confident).toBeLessThanOrEqual(5)
    expect(right + wrong.length + unclassified).toBe(50)
  })

  it('report', () => {
    if (!process.env.EVAL_REPORT) return
    for (const { r, o } of scored)
      if (o.got !== BATCH5_SCORED[r[2]!])
        console.log(`${r[0]} [${r[2]}] "${r[1]}" -> ${o.got ?? '(none)'} ${o.confidence ?? ''}`)
    for (const label of BATCH5_UNSCORED) {
      const d: Record<string, number> = {}
      HOLDOUT5.forEach((r, i) => {
        if (r[2] === label) d[outcomes[i]!.got ?? '(none)'] = (d[outcomes[i]!.got ?? '(none)'] ?? 0) + 1
      })
      console.log(label, d)
    }
  })
})
