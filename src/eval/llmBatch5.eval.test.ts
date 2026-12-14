/* eslint-disable no-console -- the live run prints its comparison */
import { describe, expect, it } from 'vitest'
import { HOLDOUT5, BATCH5_SCORED } from './holdout5'
import { askAnthropic, liveModelConfigured } from './llmAsk'
import {
  BATCH5_LABELS,
  batch5RoleRows,
  buildDomainPrompt,
  compareRoles,
  modelOnDomains,
  parseDomainAnswer,
  scoreDomains,
} from './llmBatch5'

describe('batch 5 model comparison (offline parts)', () => {
  it('turns the five mapped labels into engine-class rows in a neutral slot', () => {
    const rows = batch5RoleRows()
    expect(rows).toHaveLength(50)
    for (const [, attendees, time, expected] of rows) {
      expect(attendees).toBe(0)
      expect(time).toBe('10:00-11:00')
      expect(Object.values(BATCH5_SCORED)).toContain(expected)
    }
  })

  it('lists the ten labels, and the domain prompt asks about every title and allows "unknown"', () => {
    expect(BATCH5_LABELS).toHaveLength(10)
    const p = buildDomainPrompt(['Strength class', 'Pick up prescription'])
    expect(p).toContain('1. "Strength class"')
    expect(p).toContain('2. "Pick up prescription"')
    expect(p).toContain('unknown')
    for (const l of BATCH5_LABELS) expect(p).toContain(l)
  })

  it('parses answers and drops anything invalid, repeated or out of range', () => {
    const out = parseDomainAnswer('1: fitness\n2) Health\n2: food\n9: work\n3: nonsense\n4: unknown', 4)
    expect(out).toEqual(['fitness', 'health', null, null])
  })

  it('scores right, wrong and unanswered, overall and per label', () => {
    const s = scoreDomains(['fitness', 'fitness', 'food', 'work'], ['fitness', 'food', null, 'work'])
    expect(s).toMatchObject({ total: 4, right: 2, wrong: 1, unanswered: 1 })
    expect(s.perLabel.fitness).toEqual({ n: 2, right: 1, wrong: 1, unanswered: 0 })
    expect(s.perLabel.food).toEqual({ n: 1, right: 0, wrong: 0, unanswered: 1 })
  })

  it('runs both comparisons end to end with a fake model, in batches', async () => {
    const calls: string[] = []
    const ask = async (p: string) => (
      calls.push(p),
      p
        .split('\n')
        .filter(l => /^\d+\. /.test(l))
        .map((_, i) => `${i + 1}: unknown`)
        .join('\n')
    )
    const roles = await compareRoles(ask, 40)
    expect(roles.total).toBe(50)
    expect(roles.modelCorrect).toBe(0)
    const domains = await modelOnDomains(ask, 50)
    expect(domains.total).toBe(HOLDOUT5.length)
    expect(domains.unanswered).toBe(100)
    expect(calls.length).toBe(Math.ceil(50 / 40) + Math.ceil(100 / 50))
  })

  // Live run: ANTHROPIC_API_KEY=... LLM_MODEL=<model id> npx vitest run src/eval/llmBatch5.eval.test.ts
  // Sends the 100 synthetic batch 5 titles (no names, companies or places) to the model.
  it.skipIf(!liveModelConfigured())(
    'live: engine vs model on batch 5 roles, and the model on the ten labels',
    async () => {
      const roles = await compareRoles(askAnthropic)
      console.log('\nRoles (50 titles, engine classes): engine vs model')
      console.table(roles)
      const domains = await modelOnDomains(askAnthropic)
      console.log("\nModel on the owner's ten labels (100 titles)")
      console.log(`right ${domains.right}, wrong ${domains.wrong}, unanswered ${domains.unanswered}`)
      console.table(domains.perLabel)
      expect(roles.total).toBe(50)
    },
    180_000,
  )
})
