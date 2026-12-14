// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getDecisions, recordDecision, rulesToRevisit } from './decisions'
import { getPersonRuleOverrides, getRuleChanges, resetPersonRules, setPersonRules } from './personRules'
import { answerRevisit, proposeRelaxation } from './ruleRevisit'
import { DEFAULT_WHAT_IF_RULES, whatIf } from './whatIf'
import type { CalendarEvent } from './types'

const WED = '2026-06-03'
const T0 = Date.parse('2026-06-01T12:00:00Z')

const ev = (id: string, title: string, date: string, s: string, e: string, people = 1): CalendarEvent => ({
  id,
  title,
  date,
  startTime: s,
  endTime: e,
  location: null,
  attendees: Array.from({ length: people }, (_, i) => `p${i}@example.com`),
})
const week = (): CalendarEvent[] => [
  ev('sync', 'Team sync', WED, '09:00', '10:00', 3),
  ev('lunch', 'Lunch', WED, '12:00', '13:00'),
  ev('ws', 'Planning session', WED, '14:30', '17:00', 3),
]
const m = (n: number) => String(n).padStart(2, '0')
/** Slots that split Wednesday's only two-hour stretch: after the slot the longest stretch is about 115 minutes or less. */
const splits = (i: number) =>
  whatIf(week(), { date: WED, startTime: `10:${m(i * 10)}`, endTime: `10:${m(i * 10 + 5)}` })
const makeExceptions = (n: number) => {
  for (let i = 0; i < n; i++) recordDecision(splits(i), 'exception', T0 + i)
}

describe('person rules', () => {
  it('start as the defaults, and whatIf uses what the person set', () => {
    expect(getPersonRuleOverrides()).toEqual({})
    const slot = { date: WED, startTime: '10:00', endTime: '10:05' }
    expect(whatIf(week(), slot).rules.find(r => r.rule === 'focus')!.caused).toBe(true)
    setPersonRules({ minFocusMin: 60 })
    expect(whatIf(week(), slot).rules.find(r => r.rule === 'focus')!.caused).toBe(false)
  })

  it('lets a call’s own rules win over the stored ones', () => {
    setPersonRules({ minFocusMin: 60 })
    const slot = { date: WED, startTime: '10:00', endTime: '10:05' }
    expect(
      whatIf(week(), slot, { rules: { minFocusMin: 120 } }).rules.find(r => r.rule === 'focus')!.caused,
    ).toBe(true)
  })

  it('ignores malformed values and logs each change with what it replaced', () => {
    setPersonRules({ minFocusMin: -5, dayStart: '25:00' } as never)
    expect(getPersonRuleOverrides()).toEqual({})
    setPersonRules({ minFocusMin: 90 }, 'person', T0)
    setPersonRules({ minFocusMin: 60 }, 'person', T0 + 1)
    expect(getRuleChanges().map(c => [c.field, c.from, c.to, c.via])).toEqual([
      ['minFocusMin', 90, 60, 'person'],
      ['minFocusMin', null, 90, 'person'],
    ])
    resetPersonRules()
    expect(getPersonRuleOverrides()).toEqual({})
    expect(getRuleChanges()).toHaveLength(2)
  })
})

describe('proposing a relaxation from the person’s own exceptions', () => {
  it('proposes nothing before three exceptions', () => {
    makeExceptions(2)
    expect(proposeRelaxation('focus', T0 + 1000)).toBeNull()
  })

  it('points to the least free time they accepted, rounded down to 15 minutes', () => {
    makeExceptions(3)
    const p = proposeRelaxation('focus', T0 + 1000)!
    // the slots left 115, 105 and 95 minutes; the least is 95, rounded down to 90
    expect(p.basedOn).toBe(3)
    expect(p.value).toBe(90)
    expect(p.from).toEqual({ minFocusMin: 120 })
    expect(p.to).toEqual({ minFocusMin: 90 })
  })

  it('proposes the longest run they accepted, rounded up, for the meeting-run rule', () => {
    const wk = [ev('a', 'One', WED, '09:00', '10:30', 3), ev('b', 'Two', WED, '10:30', '11:30', 3)]
    for (let i = 0; i < 3; i++) {
      recordDecision(
        whatIf(wk, { date: WED, startTime: '11:30', endTime: `12:${m(10 + i * 10)}` }),
        'exception',
        T0 + i,
      )
    }
    const p = proposeRelaxation('run', T0 + 1000)!
    // the run was 150 minutes; the slots made it 190, 200 and 210. The longest accepted is 210.
    expect(p.value).toBe(210)
  })

  it('proposes dropping the window the exceptions landed in', () => {
    for (let i = 0; i < 3; i++) {
      recordDecision(
        whatIf(week(), { date: WED, startTime: `12:${m(i * 10)}`, endTime: `12:${m(i * 10 + 5)}` }),
        'exception',
        T0 + i,
      )
    }
    const p = proposeRelaxation('window', T0 + 1000)!
    expect(p.windows).toEqual(['12:00-13:00'])
    expect(p.to).toEqual({ noMeetingWindows: [] })
  })
})

describe('answering the question', () => {
  it('keep changes no rule and stops the question', () => {
    makeExceptions(3)
    expect(rulesToRevisit(T0 + 1000)).toHaveLength(1)
    answerRevisit('focus', 'keep', T0 + 500)
    expect(getPersonRuleOverrides()).toEqual({})
    expect(rulesToRevisit(T0 + 1000)).toEqual([])
    expect(getRuleChanges()).toEqual([])
  })

  it('relax applies the proposal, logs it as the person’s answer, and stops the question', () => {
    makeExceptions(3)
    answerRevisit('focus', 'relax', T0 + 500)
    expect(getPersonRuleOverrides()).toEqual({ minFocusMin: 90 })
    expect(getRuleChanges()[0]).toMatchObject({ field: 'minFocusMin', from: null, to: 90, via: 'revisit' })
    expect(rulesToRevisit(T0 + 1000)).toEqual([])
  })

  it('off switches the rule off', () => {
    makeExceptions(3)
    answerRevisit('focus', 'off', T0 + 500)
    expect(getPersonRuleOverrides()).toEqual({ minFocusMin: 0 })
    const r = whatIf(week(), { date: WED, startTime: '10:00', endTime: '11:30' })
    expect(r.rules.find(x => x.rule === 'focus')!.caused).toBe(false)
  })

  it('relax with nothing to propose changes nothing and leaves the question open', () => {
    makeExceptions(2)
    expect(answerRevisit('focus', 'relax', T0 + 500)).toBeNull()
    expect(getPersonRuleOverrides()).toEqual({})
  })

  it('never changes a rule by itself: recording and proposing leave the rules and the log alone', () => {
    makeExceptions(6)
    proposeRelaxation('focus', T0 + 1000)
    rulesToRevisit(T0 + 1000)
    expect(getPersonRuleOverrides()).toEqual({})
    expect(getRuleChanges()).toEqual([])
    expect(
      whatIf(week(), { date: WED, startTime: '10:00', endTime: '10:05' }).rules.find(r => r.rule === 'focus')!
        .limit,
    ).toBe(DEFAULT_WHAT_IF_RULES.minFocusMin)
    expect(getDecisions()).toHaveLength(6)
  })
})
