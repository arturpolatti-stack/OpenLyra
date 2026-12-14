/* eslint-disable no-console -- the live run prints its comparison */
import { describe, expect, it } from 'vitest'
import { buildPrompt, compare, compareWithModel, parseAnswer } from './llmCompare'
import type { CorpusRow } from './corpus'
import { HOLDOUT4 } from './holdout4'
import { askAnthropic, liveModelConfigured } from './llmAsk'

const rows: CorpusRow[] = [
  ['Board meeting', 8, '09:00-11:00', 'high-stakes'],
  ['Refactor billing module', 0, '09:00-12:00', 'deep-work'],
  ['Xyzzy', 3, '10:00-11:00', 'collaborative'],
]

describe('model comparison harness', () => {
  it('asks about every row, in order, with the classes spelled out', () => {
    const p = buildPrompt(rows)
    expect(p).toContain('1. "Board meeting" | 8 attendees | 09:00-11:00')
    expect(p).toContain('3. "Xyzzy"')
    expect(p).toContain('high-stakes')
  })

  it('parses answers and drops anything invalid, repeated or out of range', () => {
    const out = parseAnswer('1: high-stakes\n2) Deep-Work\n2: admin\n9: deep-work\n3: nonsense\nchatter', 3)
    expect(out).toEqual(['high-stakes', 'deep-work', null])
  })

  it('scores engine and model on the same rows, and who got what right', () => {
    const c = compare(rows, ['high-stakes', 'administrative', 'collaborative'])
    expect(c.total).toBe(3)
    expect(c.modelCorrect).toBe(2)
    expect(c.onlyModel + c.onlyEngine + c.both + c.neither).toBe(3)
  })

  it('batches the calls', async () => {
    const calls: string[] = []
    const ask = async (p: string) => (
      calls.push(p),
      p
        .split('\n')
        .filter(l => /^\d+\. /.test(l))
        .map((_, i) => `${i + 1}: collaborative`)
        .join('\n')
    )
    const c = await compareWithModel(HOLDOUT4, ask, 40)
    expect(calls).toHaveLength(Math.ceil(HOLDOUT4.length / 40))
    expect(c.total).toBe(HOLDOUT4.length)
  })

  // Live run: ANTHROPIC_API_KEY=... LLM_MODEL=<model id> npx vitest run src/eval/llm.eval.test.ts
  // Prints the engine and the model side by side on batch 4. Skipped without a key.
  it.skipIf(!liveModelConfigured())(
    'live: engine vs model on batch 4',
    async () => {
      const c = await compareWithModel(HOLDOUT4, askAnthropic)
      console.table(c)
      expect(c.total).toBe(HOLDOUT4.length)
    },
    120_000,
  )
})
