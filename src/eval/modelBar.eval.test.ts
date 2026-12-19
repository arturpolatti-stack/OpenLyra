/* eslint-disable no-console -- the live run prints its report */
import { describe, expect, it } from 'vitest'
import { batch5RoleRows } from './llmBatch5'
import {
  BATCH,
  askModel,
  assertNoLeak,
  parseExamples,
  systemPromptWith,
  SYSTEM_PROMPT,
  backendFromEnv,
  builtInAnswer,
  formatReport,
  parseAnswer,
  parseLot,
  promptFingerprint,
  rowItem,
  scoreBar,
  type AskSystem,
  type LotRow,
} from './modelBar'

declare const process: { env: Record<string, string | undefined> }
type Fs = { readFileSync(path: string, encoding: string): string }
const nodeFs = async () => (await import('node:fs' as string)) as Fs

const rows: LotRow[] = [
  { id: 'a', title: 'Board meeting', label: 'high-stakes' },
  { id: 'b', title: 'Zorbing ideas', label: 'social' },
  { id: 'c', title: 'Quokka sketch', label: 'deep-work' },
  { id: 'd', title: 'Zorbing notes', label: 'travel', attendees: 3, hasLink: true },
]

describe('model bar runner (offline parts)', () => {
  it('reads a lot strictly and names the bad row', () => {
    expect(parseLot([{ title: 'x', label: 'travel' }])[0]).toMatchObject({ id: 'row-1', label: 'travel' })
    expect(() => parseLot([])).toThrow(/non-empty/)
    expect(() => parseLot([{ title: 'x', label: 'banana' }])).toThrow(/row 1: label/)
    expect(() => parseLot([{ title: 'x', label: 'travel' }, { label: 'travel' }])).toThrow(/row 2: title/)
    expect(() => parseLot([{ title: 'x', label: 'travel', hour: 'ten' }])).toThrow(/hour/)
  })

  it('builds the five neutral fields only, with defaults', () => {
    expect(rowItem(rows[0])).toEqual({
      title: 'Board meeting',
      attendeeCount: 0,
      durationMin: 60,
      hour: 10,
      hasLink: false,
    })
    expect(Object.keys(rowItem(rows[3])).sort()).toEqual([
      'attendeeCount',
      'durationMin',
      'hasLink',
      'hour',
      'title',
    ])
  })

  it('runs the built-in classifier without corrections', () => {
    expect(builtInAnswer(rows[0])).toBe('high-stakes')
    expect(builtInAnswer(rows[1])).toBeNull()
  })

  it('parses fenced answers and rejects wrong length, non-JSON and unknown classes', () => {
    expect(parseAnswer('```json\n["social", null]\n```', 2)).toEqual(['social', null])
    expect(parseAnswer('["social"]', 2)).toBeNull()
    expect(parseAnswer('Sure! social', 1)).toBeNull()
    expect(parseAnswer('["banana"]', 1)).toEqual([null])
  })

  it("adds the person's own labels to the prompt only when there are some, and refuses a leak", async () => {
    expect(systemPromptWith([])).toBe(SYSTEM_PROMPT)
    const ex = parseExamples([{ title: 'padel with ana', class: 'social' }])
    expect(systemPromptWith(ex)).toContain('"padel with ana" -> social')
    expect(() => parseExamples([{ title: 'x', class: 'banana' }])).toThrow(/example 1/)
    expect(() => assertNoLeak(rows, [{ title: ' board MEETING ', class: 'social' }])).toThrow(
      /also in the lot/,
    )
    expect(() => assertNoLeak(rows, ex)).not.toThrow()
    let system = ''
    await askModel(async s => ((system = s), '[null]'), [rows[0]], ex)
    expect(system).toContain('padel with ana')
  })

  it('batches by 20, counts failed batches as unanswered and never throws', async () => {
    const many = Array.from({ length: 45 }, (_, i) => ({ ...rows[1], id: String(i) }))
    let call = 0
    const ask: AskSystem = async (_s, user) => {
      call++
      if (call === 2) throw new Error('down')
      return JSON.stringify(JSON.parse(user).map(() => 'social'))
    }
    const { answers, failedBatches } = await askModel(ask, many)
    expect(call).toBe(Math.ceil(45 / BATCH))
    expect(failedBatches).toBe(1)
    expect(answers.filter(a => a === 'social')).toHaveLength(25)
    expect(answers.filter(a => a === null)).toHaveLength(20)
  })

  it('scores the two bars; only the anthropic backend counts', () => {
    const builtIn = rows.map(builtInAnswer) // a: right; b,c,d blank (b, c blank; d is read as a meeting from its link and guests, wrongly)
    const good = scoreBar(rows, builtIn, ['high-stakes', 'social', 'deep-work', null], {
      model: 'm',
      backend: 'anthropic',
      failedBatches: 0,
    })
    expect(good.bar1.pass).toBe(true)
    expect(good.bar2.pass).toBe(true)
    expect(good.blank).toMatchObject({ rows: 2, model: { answered: 2, right: 2 } })
    expect(good.countsTowardBar).toBe(true)
    const bad = scoreBar(rows, builtIn, ['high-stakes', 'travel', 'travel', 'social'], {
      model: 'm',
      backend: 'openai',
      failedBatches: 0,
    })
    expect(bad.bar1.pass).toBe(false)
    expect(bad.bar2.pass).toBe(false)
    expect(bad.countsTowardBar).toBe(false)
    expect(formatReport(bad)).toContain('INFORMATIONAL ONLY')
    expect(formatReport(good)).toContain('bar 3')
    expect(promptFingerprint()).toMatch(/^[0-9a-f]{8}$/)
  })
})

// Live run (the lot, the key and the titles stay on the machine running this):
//   BAR_BACKEND=anthropic BAR_MODEL=<model id> ANTHROPIC_API_KEY=... BAR_LOT=lot6.json npm run eval:model
//   BAR_BACKEND=openai BAR_MODEL=llama3.1:8b [BAR_BASE_URL=http://localhost:11434/v1] BAR_LOT=lot6.json npm run eval:model
//   Add BAR_EXAMPLES=labels.json (the person's own `{title, class}` corrections, none of them in the lot) to compare with and without them.
// Without BAR_LOT it runs the 50 mapped titles of batch 5, which is spent: a smoke test, not a result.
describe.skipIf(!backendFromEnv())('live: model against the bar', () => {
  it('prints the report', async () => {
    const live = backendFromEnv()!
    const lot = process.env.BAR_LOT
      ? parseLot(JSON.parse((await nodeFs()).readFileSync(process.env.BAR_LOT, 'utf8')))
      : batch5RoleRows().map(([title, , , label], i): LotRow => ({ id: `b5-${i}`, title, label }))
    if (!process.env.BAR_LOT) console.log('\nNo BAR_LOT: using batch 5 (spent). A smoke test, not a result.')
    const { answers, failedBatches } = await askModel(live.ask, lot)
    const report = scoreBar(lot, lot.map(builtInAnswer), answers, {
      model: live.model,
      backend: live.backend,
      failedBatches,
    })
    console.log(`\n${formatReport(report)}`)
    expect(report.rows).toBe(lot.length)
  }, 600_000)
})
