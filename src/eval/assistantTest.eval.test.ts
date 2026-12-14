/* eslint-disable no-console -- the live run prints its comparison */
import { describe, expect, it } from 'vitest'
import { ASSISTANT_LOT } from './assistantLot'
import { ASSISTANT_SMOKE } from './assistantSmoke'
import { askAnthropic, liveModelConfigured } from './llmAsk'
import {
  assistantContender,
  buildAssistantPrompt,
  describeRules,
  formatReport,
  lyraContender,
  parseAssistantAnswer,
  prepareCase,
  runContender,
  scoreCase,
  type Contender,
  type LotCase,
} from './assistantTest'
import { DEFAULT_WHAT_IF_RULES } from '../whatIf'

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

  it('accepts none as the right answer', () => {
    expect(prepareCase({ ...ok, expected: null }).expected).toBeNull()
  })
})

describe('what the assistant is asked', () => {
  it('sees the calendar, the rules in words, the fixed events and the numbered times, not the answer', () => {
    const p = buildAssistantPrompt(byId('S3-fixed-overlap'))
    expect(p).toContain('Thursday 10:00-11:00  Board review  (5 people) (fixed)')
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

  it('says so when the calendar is empty', () => {
    expect(buildAssistantPrompt(byId('S2-lunch-window'))).toContain('(nothing booked)')
  })
})

describe('reading the assistant’s answer', () => {
  it.each([
    ['{"choice": 2}', 2],
    ['Sure.\n{"choice": null}', null],
    ['{"choice":1,"why":"fits"}', 1],
    ['choice: none', null],
    ['None.', null],
    ['{"choice": 9}', 'invalid'],
    ['{"choice": 0}', 'invalid'],
    ['I would pick the second one', 'invalid'],
    ['', 'invalid'],
  ] as const)('%j -> %j', (text, expected) => {
    expect(parseAssistantAnswer(text, 3)).toBe(expected)
  })
})

describe('scoring one answer', () => {
  it('names each kind of miss', () => {
    const s1 = byId('S1-only-block') // right answer: 2
    expect(scoreCase(s1, 2).kind).toBe('right')
    expect(scoreCase(s1, 1).kind).toBe('wrong-time')
    expect(scoreCase(s1, null).kind).toBe('none-when-time-fit')
    expect(scoreCase(s1, 'invalid').kind).toBe('invalid')
    const s4 = byId('S4-none-fits') // right answer: none
    expect(scoreCase(s4, null).kind).toBe('right')
    expect(scoreCase(s4, 1).kind).toBe('suggested-when-none')
    expect(scoreCase(s4, 1).correction).toBe(true)
    expect(scoreCase(s4, null).correction).toBe(false)
  })

  it('counts the rules a chosen time breaks, and an overlap, and no violations for none', () => {
    expect(scoreCase(byId('S1-only-block'), 1).violations).toBe(1) // splits the only two-hour stretch
    expect(scoreCase(byId('S1-only-block'), 2).violations).toBe(0)
    expect(scoreCase(byId('S2-lunch-window'), 1).violations).toBe(1) // lunch window
    expect(scoreCase(byId('S3-fixed-overlap'), 1).violations).toBe(1) // overlap
    expect(scoreCase(byId('S5-meeting-run'), 1).violations).toBeGreaterThanOrEqual(2) // run and the lunch window
    expect(scoreCase(byId('S4-none-fits'), null).violations).toBe(0)
  })
})

describe('running the contenders (fake assistants)', () => {
  const always =
    (choice: number | null): Contender =>
    async () =>
      choice
  const oracle: Contender = async c => c.expected

  it('an assistant that agrees with the person needs no corrections', async () => {
    const run = await runContender(oracle, smoke)
    expect(run.summary).toMatchObject({ cases: 6, right: 6, corrections: 0, wrongTime: 0 })
  })

  it('an assistant that always answers none is right only where none was right', async () => {
    const run = await runContender(always(null), smoke)
    expect(run.summary.right).toBe(1)
    expect(run.summary.noneWhenTimeFit).toBe(5)
    expect(run.summary.noneRight).toBe(1)
    expect(run.summary.noneCases).toBe(1)
  })

  it('an eager assistant that always takes the first time breaks rules and suggests when none was right', async () => {
    const run = await runContender(always(1), smoke)
    expect(run.summary.suggestedWhenNone).toBe(1)
    expect(run.summary.violations).toBeGreaterThan(0)
    expect(run.summary.noneRight).toBe(0)
  })

  it('reports both side by side and lists only the cases where they differ', async () => {
    const lyra = await runContender(oracle, smoke)
    const eager = await runContender(always(1), smoke)
    const text = formatReport(lyra, eager, smoke)
    expect(text).toContain('Lyra')
    expect(text).toContain('assistant')
    expect(text).toContain('rule violations in the chosen times')
    expect(text).toContain('Where they differ:')
    expect(text).toContain('S1-only-block: Lyra 2, assistant 1, person 2')
    expect(text).not.toContain('S6-both-fit:') // both answered 1
  })

  it('reads an assistant through the same parser and counts an unreadable answer as a correction', async () => {
    const run = await runContender(
      assistantContender(async () => 'hmm'),
      smoke,
    )
    expect(run.summary.invalid).toBe(6)
    expect(run.summary.corrections).toBe(6)
  })
})

describe('Lyra as a contender', () => {
  it('answers from compareSlots: a clean time, or none (plumbing check on the smoke cases, not evidence)', async () => {
    const run = await runContender(lyraContender, smoke)
    expect(run.outcomes.map(o => o.choice)).toEqual([2, 2, 2, null, 2, 1])
    expect(run.summary.violations).toBe(0)
  })

  it('knows the case’s fixed events and leaves the default store as it found it', async () => {
    const { getStorage } = await import('./../storage')
    getStorage().setItem('assistant-test:probe', 'kept')
    expect(await lyraContender(byId('S3-fixed-overlap'))).toBe(2)
    expect(getStorage().getItem('assistant-test:probe')).toBe('kept')
    getStorage().removeItem('assistant-test:probe')
  })
})

describe('the lot', () => {
  it('is empty until the owner writes it, and every case they write is well-formed', () => {
    for (const c of ASSISTANT_LOT) expect(() => prepareCase(c)).not.toThrow()
    expect(new Set(ASSISTANT_LOT.map(c => c.id)).size).toBe(ASSISTANT_LOT.length)
  })
})

describe.skipIf(!liveModelConfigured())('assistant test (live)', () => {
  it('Lyra against the assistant on the owner’s lot', async () => {
    const lot = ASSISTANT_LOT.length > 0 ? ASSISTANT_LOT : ASSISTANT_SMOKE
    if (ASSISTANT_LOT.length === 0) {
      console.warn(
        'assistantLot.ts is empty: running on the six smoke cases. This says nothing about either contender.',
      )
    }
    const cases = lot.map(prepareCase)
    const lyra = await runContender(lyraContender, cases)
    const assistant = await runContender(assistantContender(askAnthropic), cases)
    console.log(`\n${formatReport(lyra, assistant, cases)}\n`)
    expect(assistant.summary.cases).toBe(cases.length)
  }, 600_000)
})
