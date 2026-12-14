/* eslint-disable no-console -- the live run prints its comparison */
import { describe, expect, it } from 'vitest'
import { ASSISTANT_LOT } from './assistantLot'
import { ASSISTANT_SMOKE } from './assistantSmoke'
import { askAnthropic, liveModelConfigured } from './llmAsk'
import { exportPrompts, importAnswers, runImported } from './assistantIO'
import {
  assistantContender,
  buildAssistantPrompt,
  describeRules,
  formatReport,
  lyraContender,
  lyraSharedRulesContender,
  parseAssistantAnswer,
  prepareCase,
  runContender,
  scoreCase,
  type Contender,
  type LotCase,
} from './assistantTest'
import { DEFAULT_WHAT_IF_RULES, whatIf } from '../whatIf'

const smoke = ASSISTANT_SMOKE.map(prepareCase)
const byId = (id: string) => smoke.find(c => c.id === id)!

describe('writing a case', () => {
  const ok: LotCase = { id: 'X', why: 'w', events: [], slots: [['mon', '10:00', '10:30']], expected: 1 }

  it('turns the compact form into a week, times and rules', () => {
    const c = prepareCase({ ...ok, events: [['wed', '09:00', '10:00', 'Sync', 3, 'fixed']] })
    expect(c.week[0]).toMatchObject({ date: '2026-06-03', title: 'Sync' })
    expect(c.week[0].attendees).toHaveLength(3)
    expect(c.fixedTitles).toEqual(['Sync'])
    expect(c.slots[0]).toEqual({ date: '2026-06-01', startTime: '10:00', endTime: '10:30' })
    expect(c.rules).toEqual(DEFAULT_WHAT_IF_RULES)
  })

  it('says what is wrong with a case instead of scoring nonsense', () => {
    expect(() => prepareCase({ ...ok, slots: [['sun' as never, '10:00', '10:30']] })).toThrow(/unknown day/)
    expect(() => prepareCase({ ...ok, slots: [['mon', '11:00', '10:00']] })).toThrow(/ends before it starts/)
    expect(() => prepareCase({ ...ok, expected: 2 })).toThrow(/expected must be/)
    expect(() => prepareCase({ ...ok, expected: 0 })).toThrow(/expected must be/)
    expect(() => prepareCase({ ...ok, slots: [] })).toThrow(/no candidate times/)
  })

  it('accepts several times as the right answer, sorted, and rejects a bad list', () => {
    const two = {
      ...ok,
      slots: [
        ['mon', '10:00', '10:30'],
        ['mon', '11:00', '11:30'],
        ['mon', '14:00', '14:30'],
      ] as LotCase['slots'],
    }
    expect(prepareCase({ ...two, expected: [3, 1] }).expected).toEqual([1, 3])
    expect(prepareCase({ ...two, expected: 2 }).expected).toEqual([2])
    expect(() => prepareCase({ ...two, expected: [] })).toThrow(/expected must be/)
    expect(() => prepareCase({ ...two, expected: [1, 1] })).toThrow(/expected must be/)
    expect(() => prepareCase({ ...two, expected: [1, 4] })).toThrow(/expected must be/)
  })

  it('accepts none as the right answer', () => {
    expect(prepareCase({ ...ok, expected: null }).expected).toBeNull()
  })
})

describe('what the assistant is asked', () => {
  it('sees the calendar, the rules in words, the fixed events and the numbered times, not the answer', () => {
    const p = buildAssistantPrompt(byId('S3'))
    expect(p).toContain('Thursday 10:00-11:00  Board review  (5 people) [meeting, busy] (fixed)')
    expect(p).toContain('1. Thursday 10:30-11:00')
    expect(p).toContain('2. Thursday 14:00-14:30')
    expect(p).toContain('No meetings between 12:00 and 13:00')
    expect(p).toContain('{"choice": <number of the time, or null>}')
    expect(p).not.toContain('expected')
    expect(p).not.toContain('person prefers')
  })

  it('states each rule with the numbers the engine measures', () => {
    const text = describeRules({ ...DEFAULT_WHAT_IF_RULES, minFocusMin: 90, maxMeetingRunMin: 240 }).join(
      '\n',
    )
    expect(text).toContain('between 09:00 and 18:00')
    expect(text).toContain('free stretch of 1 hours 30 minutes')
    expect(text).toContain('more than 4 hours of meetings')
  })

  it('words each rule the way the engine measures it, so both sides use one criterion', () => {
    const p = buildAssistantPrompt(byId('S1'))
    expect(p).toContain('apply each rule exactly as worded')
    expect(p).toContain('already in the calendar without the new meeting is not held against any time')
    expect(p).toContain('shorter than it was without the new meeting')
    expect(p).toContain('there was none there without it')
    expect(p).toContain(
      'the longest run is more than 3 hours of meetings and longer than the longest run was without it',
    )
    expect(p).toContain('does not break the rule')
    expect(p).toContain('least from the longest free stretch')
  })

  it('says so when the calendar is empty', () => {
    expect(buildAssistantPrompt(byId('S2'))).toContain('(nothing booked)')
  })
})

describe('what counts as a meeting and as free time', () => {
  const week = prepareCase({
    id: 'K1',
    why: 'x',
    events: [
      ['mon', '09:00', '10:00', 'Weekly call'], // a title that the engine reads as a meeting, alone in the calendar
      ['mon', '10:00', '11:00', 'Design review', 4], // several people
      ['mon', '11:00', '12:00', 'Deep work'], // alone, no meeting word
      ['mon', '14:00', '16:00', 'Free block'], // a free block: takes no free time
      ['mon', '16:00', '17:00', 'Free slot sync', 3], // free by its title and several people: both labels
    ],
    slots: [['mon', '17:00', '17:30']],
    expected: null,
  })

  it('labels every event the way the engine counts it, not by guesswork from the title', () => {
    const p = buildAssistantPrompt(week)
    expect(p).toContain('Weekly call  (just you) [meeting, busy]')
    expect(p).toContain('Design review  (4 people) [meeting, busy]')
    expect(p).toContain('Deep work  (just you) [not a meeting, busy]')
    expect(p).toContain('Free block  (just you) [not a meeting, free]')
    expect(p).toContain('Free slot sync  (3 people) [meeting, free]')
    expect(p).toContain('only meetings count for rules 2 and 3')
    expect(p).toContain('a busy event takes free time for rule 1, a free event does not')
    expect(p).toContain('The new meeting is a meeting and is busy')
  })

  it('and the engine counts them that way when it scores a time', () => {
    const impact = whatIf(week.week, week.slots[0], { rules: week.rules })
    const r = (rule: string) => impact.rules.find(x => x.rule === rule)!
    // meetings: Weekly call + Design review back to back (2h); "Deep work" is not one
    expect(r('run').before).toBe(120)
    // busy time is 09:00-12:00 only: both free-labelled events leave 12:00-18:00 open (6h);
    // the new meeting at 17:00 leaves 12:00-17:00 (5h)
    expect(r('focus').before).toBe(360)
    expect(r('focus').after).toBe(300)
  })
})

describe('reading the assistant’s answer', () => {
  it.each([
    ['{"choice": 2}', 2],
    ['{"choice": null}', null],
    ['  {"choice":1,"why":"fits"}\n', 1],
    ['```json\n{"choice": 3}\n```', 3],
    ['{"choice": 1.0}', 1], // JSON for the whole number 1
    // none of these may become a choice, and none may become "none"
    ['{"choice": 1.5}', 'invalid'],
    ['{"choice": nullish}', 'invalid'],
    ['{"choice": "1"}', 'invalid'],
    ['{"choice": true}', 'invalid'],
    ['{"choice": [1]}', 'invalid'],
    ['{"choice": 9}', 'invalid'],
    ['{"choice": 0}', 'invalid'],
    ['{"choice": -1}', 'invalid'],
    ['{"choice": 1e0, "extra": }', 'invalid'],
    ['{"pick": 1}', 'invalid'],
    ['[{"choice": 1}]', 'invalid'],
    ['Sure.\n{"choice": null}', 'invalid'],
    ['{"choice": 1} {"choice": 2}', 'invalid'],
    ['choice: none', 'invalid'],
    ['None.', 'invalid'],
    ['I would pick the second one', 'invalid'],
    ['', 'invalid'],
  ] as const)('%j -> %j', (text, expected) => {
    expect(parseAssistantAnswer(text, 3)).toBe(expected)
  })
})

describe('scoring one answer', () => {
  it('names each kind of miss', () => {
    const s1 = byId('S1') // right answer: 2
    expect(scoreCase(s1, 2).kind).toBe('right')
    expect(scoreCase(s1, 1).kind).toBe('wrong-time')
    expect(scoreCase(s1, null).kind).toBe('none-when-time-fit')
    expect(scoreCase(s1, 'invalid').kind).toBe('invalid')
    const s4 = byId('S4') // right answer: none
    expect(scoreCase(s4, null).kind).toBe('right')
    expect(scoreCase(s4, 1).kind).toBe('suggested-when-none')
    expect(scoreCase(s4, 1).correction).toBe(true)
    expect(scoreCase(s4, null).correction).toBe(false)
  })

  it('counts the rules a chosen time breaks, and an overlap, and no violations for none', () => {
    expect(scoreCase(byId('S1'), 1).violations).toBe(1) // splits the only two-hour stretch
    expect(scoreCase(byId('S1'), 2).violations).toBe(0)
    expect(scoreCase(byId('S2'), 1).violations).toBe(1) // lunch window
    expect(scoreCase(byId('S3'), 1).violations).toBe(1) // overlap
    expect(scoreCase(byId('S5'), 1).violations).toBeGreaterThanOrEqual(2) // run and the lunch window
    expect(scoreCase(byId('S4'), null).violations).toBe(0)
  })
})

describe('running the contenders (fake assistants)', () => {
  const always =
    (choice: number | null): Contender =>
    async () =>
      choice
  const oracle: Contender = async c => c.expected?.[0] ?? null
  const n = smoke.length

  it('an assistant that agrees with the person needs no corrections', async () => {
    const run = await runContender(oracle, smoke)
    expect(run.summary).toMatchObject({ cases: n, right: n, corrections: 0, wrongTime: 0 })
  })

  it('any of the times the person would accept counts as right', async () => {
    const s6 = byId('S6') // expected 1 or 2
    expect(s6.expected).toEqual([1, 2])
    expect(scoreCase(s6, 1).kind).toBe('right')
    expect(scoreCase(s6, 2).kind).toBe('right')
    expect(scoreCase(s6, null).kind).toBe('none-when-time-fit')
  })

  it('an assistant that always answers none is right only where none was right', async () => {
    const run = await runContender(always(null), smoke)
    expect(run.summary.right).toBe(1)
    expect(run.summary.noneWhenTimeFit).toBe(n - 1)
    expect(run.summary.noneRight).toBe(1)
    expect(run.summary.noneCases).toBe(1)
  })

  it('an eager assistant that always takes the first time breaks rules and suggests when none was right', async () => {
    const run = await runContender(always(1), smoke)
    expect(run.summary.suggestedWhenNone).toBe(1)
    expect(run.summary.violations).toBeGreaterThan(0)
    expect(run.summary.noneRight).toBe(0)
  })

  it('reports three columns and lists only the cases where they are not all the same', async () => {
    const full = await runContender(lyraContender, smoke)
    const shared = await runContender(lyraSharedRulesContender, smoke)
    const eager = await runContender(always(1), smoke)
    const text = formatReport(
      [
        { name: 'Lyra (full)', run: full },
        { name: 'Lyra (shared rules)', run: shared },
        { name: 'ChatGPT', run: eager },
      ],
      smoke,
    )
    expect(text).toContain('Lyra (full)')
    expect(text).toContain('Lyra (shared rules)')
    expect(text).toContain('ChatGPT')
    expect(text).toContain('rule violations in the chosen times')
    expect(text).toContain('S1: Lyra (full) 2, Lyra (shared rules) 2, ChatGPT 1, person 2')
    expect(text).toContain('S7: Lyra (full) none, Lyra (shared rules) 1, ChatGPT 1, person 1')
    expect(text).not.toContain('S6:') // all three answered 1: nothing to read there
  })

  it('reads an assistant through the same parser and counts an unreadable answer as a correction', async () => {
    const run = await runContender(
      assistantContender(async () => 'hmm'),
      smoke,
    )
    expect(run.summary.invalid).toBe(n)
    expect(run.summary.corrections).toBe(n)
  })
})

describe('Lyra as two contenders', () => {
  const runCase = (slot: LotCase['slots'][number]) =>
    prepareCase({
      id: 'R1',
      why: 'x',
      // a 3h run in the morning, and a separate 2h10 run in the afternoon; the limit is 2h
      events: [
        ['mon', '09:00', '10:00', 'Review A', 2],
        ['mon', '10:00', '11:00', 'Review B', 2],
        ['mon', '11:00', '12:00', 'Review C', 2],
        ['mon', '14:00', '14:40', 'Sync A', 2],
        ['mon', '14:40', '16:10', 'Sync B', 2],
      ],
      slots: [slot],
      expected: null,
      rules: { maxMeetingRunMin: 120 },
    })

  it('a run that is not the day’s longest does not break the run rule, in the engine and in the prompt', async () => {
    // 2h10 -> 2h30, over the limit, but the day's longest run was already 3h and stays 3h
    const c = runCase(['mon', '16:10', '16:30'])
    expect(scoreCase(c, 1).violations).toBe(0)
    expect(await lyraSharedRulesContender(c)).toBe(1)
    const p = buildAssistantPrompt(c)
    expect(p).toContain(
      'longest run is more than 2 hours of meetings and longer than the longest run was without it',
    )
    expect(p).toContain("Lengthening a run that is not the day's longest run does not break the rule")
  })

  it('lengthening the day’s longest run past the limit does break it', async () => {
    const c = runCase(['mon', '12:00', '12:30']) // 3h -> 3h30, and it is the longest
    expect(scoreCase(c, 1).violations).toBeGreaterThanOrEqual(1)
    expect(await lyraSharedRulesContender(c)).toBeNull()
  })

  it('full: a clean time, or none (plumbing check on the smoke cases, not evidence)', async () => {
    const run = await runContender(lyraContender, smoke)
    expect(run.outcomes.map(o => o.choice)).toEqual([2, 2, 2, null, 2, 1, null])
    expect(run.summary.violations).toBe(0)
  })

  it('shared rules: the same, except where the only objection is an alert beyond the three rules', async () => {
    const run = await runContender(lyraSharedRulesContender, smoke)
    expect(run.outcomes.map(o => o.choice)).toEqual([2, 2, 2, null, 2, 1, 1])
    expect(run.summary.violations).toBe(0)
    // S7: no rule broken, but the day becomes all meetings: that is what the full Lyra weighs and nobody else was told
    expect(run.outcomes[6].newAlerts).toBeGreaterThan(0)
  })

  it('shared rules: of times that break nothing, the one that takes the least focus, then the first', async () => {
    const c = prepareCase({
      id: 'T1',
      why: 'x',
      events: [['mon', '09:00', '10:00', 'Sync', 2]],
      // 1 takes more of the afternoon stretch than 2 and 3, which are the same time: 2 wins the tie
      slots: [
        ['mon', '16:00', '17:00'],
        ['mon', '10:00', '10:30'],
        ['mon', '10:00', '10:30'],
      ],
      expected: 2,
    })
    expect(await lyraSharedRulesContender(c)).toBe(2)
  })

  it('knows the case’s fixed events and leaves the default store as it found it', async () => {
    const { getStorage } = await import('./../storage')
    getStorage().setItem('assistant-test:probe', 'kept')
    expect(await lyraContender(byId('S3'))).toBe(2)
    expect(await lyraSharedRulesContender(byId('S3'))).toBe(2)
    expect(getStorage().getItem('assistant-test:probe')).toBe('kept')
    getStorage().removeItem('assistant-test:probe')
  })
})

// ── the file round trip ─────────────────────────────────────────────────────

describe('prompts file', () => {
  const lot = ASSISTANT_SMOKE.map(prepareCase)

  it('has an id and a prompt per case and nothing that gives the answer away', () => {
    const text = exportPrompts(lot)
    const file = JSON.parse(text) as { prompts: Array<Record<string, unknown>> }
    expect(file.prompts.map(p => Object.keys(p))).toEqual(lot.map(() => ['id', 'prompt']))
    expect(file.prompts.map(p => p.prompt)).toEqual(lot.map(buildAssistantPrompt))
    for (const c of ASSISTANT_SMOKE) expect(text).not.toContain(c.why)
    expect(text).not.toMatch(/expected|person prefers|would take either/i)
  })

  it('refuses ids that read like words, and duplicate ids', () => {
    const named = { ...lot[0], id: 'none-fits' }
    expect(() => exportPrompts([named])).toThrow(/give the answer away/)
    expect(() => exportPrompts([lot[0], lot[0]])).toThrow(/duplicate case ids/)
  })
})

describe('answers file', () => {
  const lot = ASSISTANT_SMOKE.map(prepareCase)
  const full = (over: Record<string, unknown> = {}) =>
    lot.map(c => ({ id: c.id, answer: `{"choice": ${c.expected?.[0] ?? 'null'}}`, ...over }))
  const import_ = (answers: unknown) => importAnswers(JSON.stringify({ answers }), lot)

  it('reads replies pasted as they are, and choices read by hand', () => {
    const r = import_([
      ...full().slice(0, 2),
      { id: 'S3', answer: '```json\n{"choice": 2}\n```' },
      { id: 'S4', choice: null },
      { id: 'S5', choice: 2 },
      { id: 'S6', answer: '{"choice": 1}' },
      { id: 'S7', answer: '{"choice":1}' },
    ])
    expect(r.errors).toEqual([])
    expect(r.invalid).toEqual([])
    expect([...r.answers.values()]).toEqual([2, 2, 2, null, 2, 1, 1])
    expect(importAnswers(JSON.stringify(full()), lot).errors).toEqual([]) // a bare list works too
  })

  it('scores them with the same code as the live run', () => {
    const r = import_(full())
    const run = runImported(lot, r)
    expect(run.summary).toMatchObject({ cases: lot.length, right: lot.length, corrections: 0 })
  })

  it('an unreadable answer is invalid, never none', () => {
    const r = import_([
      ...full().slice(0, 3),
      { id: 'S4', answer: 'I would say the second works' },
      { id: 'S5', answer: '{"choice": 9}' },
      { id: 'S6', choice: '2' },
      { id: 'S7', answer: '{"choice": 1.5}' },
    ])
    expect(r.errors).toEqual([])
    expect(r.invalid).toEqual(['S4', 'S5', 'S6', 'S7'])
    for (const id of r.invalid) expect(r.answers.get(id)).toBe('invalid')
    const run = runImported(lot, r)
    expect(run.summary.invalid).toBe(4)
    expect(run.summary.noneRight).toBe(0) // S4's right answer is none, and "unreadable" did not become it
  })

  it('flags duplicate, missing and unknown ids, and will not score until they are fixed', () => {
    const r = import_([...full().slice(1), { id: 'S2', choice: 1 }, { id: 'Z9', choice: 1 }])
    expect(r.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('unknown id "Z9"'),
        expect.stringContaining('duplicate id "S2" (2 entries)'),
        expect.stringContaining('no answer for: S1'),
      ]),
    )
    expect(r.answers.has('S2')).toBe(false) // it does not pick one of two
    expect(() => runImported(lot, r)).toThrow(/answers not scored/)
  })

  it('flags a file that is not JSON, not the right shape, or has malformed entries', () => {
    expect(importAnswers('not json', lot).errors[0]).toMatch(/not valid JSON/)
    expect(importAnswers('{"foo": 1}', lot).errors[0]).toMatch(/expected \{"answers"/)
    const r = import_([null, { answer: 'x' }, { id: 'S1' }, { id: 'S2', answer: '{"choice": 1}', choice: 1 }])
    expect(r.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('entry 1 is not an object'),
        expect.stringContaining('entry 2 has no id'),
        expect.stringContaining('entry "S1" must have exactly one'),
        expect.stringContaining('entry "S2" must have exactly one'),
      ]),
    )
  })
})

describe('the lot', () => {
  it('is empty until the owner writes it, and every case they write is well-formed', () => {
    for (const c of ASSISTANT_LOT) expect(() => prepareCase(c)).not.toThrow()
    expect(new Set(ASSISTANT_LOT.map(c => c.id)).size).toBe(ASSISTANT_LOT.length)
  })
})

// ── opt-in runs ─────────────────────────────────────────────────────────────

declare const process: { env: Record<string, string | undefined> }
interface Fs {
  readFileSync(path: string, enc: 'utf8'): string
  writeFileSync(path: string, data: string): void
}
const nodeFs = async () => (await import('node:fs' as string)) as Fs
const lotOrSmoke = () => {
  if (ASSISTANT_LOT.length === 0) {
    console.warn('assistantLot.ts is empty: using the smoke cases. This says nothing about any contender.')
  }
  return (ASSISTANT_LOT.length > 0 ? ASSISTANT_LOT : ASSISTANT_SMOKE).map(prepareCase)
}

// ASSISTANT_PROMPTS_OUT=prompts.json npx vitest run src/eval/assistantTest.eval.test.ts
describe.skipIf(!process.env.ASSISTANT_PROMPTS_OUT)('write the prompts file', () => {
  it('one prompt per case, with no right answer in it', async () => {
    const fs = await nodeFs()
    fs.writeFileSync(process.env.ASSISTANT_PROMPTS_OUT!, exportPrompts(lotOrSmoke()))
  })
})

// ASSISTANT_ANSWERS=answers.json [ASSISTANT_NAME=ChatGPT] npx vitest run src/eval/assistantTest.eval.test.ts
describe.skipIf(!process.env.ASSISTANT_ANSWERS)('score pasted answers', () => {
  it('Lyra (full), Lyra (shared rules) and the assistant, on the same cases', async () => {
    const fs = await nodeFs()
    const cases = lotOrSmoke()
    const imported = importAnswers(fs.readFileSync(process.env.ASSISTANT_ANSWERS!, 'utf8'), cases)
    if (imported.invalid.length > 0)
      console.warn(`unreadable answers, scored as such: ${imported.invalid.join(', ')}`)
    const assistant = runImported(cases, imported)
    const full = await runContender(lyraContender, cases)
    const shared = await runContender(lyraSharedRulesContender, cases)
    const name = process.env.ASSISTANT_NAME ?? 'assistant'
    console.log(
      `\n${formatReport(
        [
          { name: 'Lyra (full)', run: full },
          { name: 'Lyra (shared rules)', run: shared },
          { name, run: assistant },
        ],
        cases,
      )}\n`,
    )
  })
})

describe.skipIf(!liveModelConfigured())('assistant test (live)', () => {
  it('Lyra (full), Lyra (shared rules) and a model, on the owner’s lot', async () => {
    const cases = lotOrSmoke()
    const full = await runContender(lyraContender, cases)
    const shared = await runContender(lyraSharedRulesContender, cases)
    const assistant = await runContender(assistantContender(askAnthropic), cases)
    console.log(
      `\n${formatReport(
        [
          { name: 'Lyra (full)', run: full },
          { name: 'Lyra (shared rules)', run: shared },
          { name: 'assistant', run: assistant },
        ],
        cases,
      )}\n`,
    )
    expect(assistant.summary.cases).toBe(cases.length)
  }, 600_000)
})
