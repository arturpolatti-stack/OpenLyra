// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EN_COPY, PT_BR_COPY, type Copy } from './copy'
import { describeImpact } from './whatIfText'
import { compareSlots, whatIf } from './whatIf'
import { getPersonRuleOverrides, resetPersonRules, setPersonRules } from './personRules'
import type { CalendarEvent } from './types'

const WED = '2026-06-03'
const SAT = '2026-06-06'
const SUN = '2026-06-07'
const at = (date: string, startTime: string, endTime: string) => ({ date, startTime, endTime })
const standup: CalendarEvent = {
  id: 'a',
  title: 'Standup',
  date: WED,
  startTime: '10:00',
  endTime: '10:30',
  isAllDay: false,
  location: null,
  attendees: ['me@example.com', 'b@example.com'],
}

describe('a slot outside working hours or days', () => {
  it('inside 09:00–18:00 on a weekday stays clean', () => {
    const i = whatIf([standup], at(WED, '14:00', '14:30'))
    expect(i.verdict).toBe('clean')
    expect(i.offHours).toEqual({ outsideHours: false, nonWorkDay: false })
    expect(i.cost.offHours).toBe(0)
  })

  it.each([
    ['06:30', '07:00'],
    ['08:30', '09:30'],
    ['17:30', '18:30'],
    ['19:00', '19:30'],
  ])('%s–%s is costly, not blocked, and says why', (s, e) => {
    const i = whatIf([standup], at(WED, s, e))
    expect(i.verdict).toBe('costly')
    expect(i.offHours.outsideHours).toBe(true)
    expect(describeImpact(i, EN_COPY).reasons.join(' ')).toMatch(/outside your working hours/)
    expect(describeImpact(i, PT_BR_COPY).reasons.join(' ')).toMatch(/fora do seu horário/)
  })

  it('exactly 09:00–18:00 is inside', () => {
    expect(whatIf([], at(WED, '09:00', '18:00')).offHours.outsideHours).toBe(false)
  })

  it('a Saturday or Sunday is costly even at midday', () => {
    for (const d of [SAT, SUN]) {
      const i = whatIf([], at(d, '11:00', '11:30'))
      expect(i.verdict).toBe('costly')
      expect(i.offHours).toEqual({ outsideHours: false, nonWorkDay: true })
    }
    expect(describeImpact(whatIf([], at(SAT, '11:00', '11:30')), PT_BR_COPY).reasons.join(' ')).toMatch(
      /não trabalha/,
    )
  })

  it('the rules can name other work days and other hours', () => {
    expect(whatIf([], at(SAT, '11:00', '11:30'), { rules: { workDays: [1, 2, 3, 4, 5, 6] } }).verdict).toBe(
      'clean',
    )
    expect(whatIf([], at(WED, '07:00', '07:30'), { rules: { dayStart: '07:00' } }).verdict).toBe('clean')
  })

  it('compareSlots puts the in-hours slot first', () => {
    const c = compareSlots(
      [],
      [at(WED, '19:00', '19:30'), at(SAT, '11:00', '11:30'), at(WED, '15:00', '15:30')],
    )
    expect(c.best?.slot.startTime).toBe('15:00')
    expect(c.ranked.map(i => i.verdict)).toEqual(['clean', 'costly', 'costly'])
  })

  it('an old catalog without the new wording falls back to English', () => {
    const old = {
      ...EN_COPY,
      whatIf: {
        ...EN_COPY.whatIf!,
        reasons: { ...EN_COPY.whatIf!.reasons, outsideHours: undefined, nonWorkDay: undefined },
      },
    } as Copy
    const text = describeImpact(whatIf([], at(SAT, '19:00', '19:30')), old).reasons.join(' ')
    expect(text).toMatch(/outside your working hours/)
    expect(text).toMatch(/do not work/)
  })

  it('a slot past midnight is outside hours; one that reaches a Saturday counts the weekend', () => {
    const i = whatIf([], { date: '2026-06-05', endDate: SAT, startTime: '23:00', endTime: '01:00' })
    expect(i.offHours).toEqual({ outsideHours: true, nonWorkDay: true })
  })
})

describe('workDays as a person rule', () => {
  it('is stored, sorted and de-duplicated; bad values are ignored', () => {
    resetPersonRules()
    try {
      setPersonRules({ workDays: [6, 1, 1, 2] })
      expect(getPersonRuleOverrides().workDays).toEqual([1, 2, 6])
      setPersonRules({ workDays: [] })
      setPersonRules({ workDays: [9] as number[] })
      expect(getPersonRuleOverrides().workDays).toEqual([1, 2, 6])
    } finally {
      resetPersonRules()
    }
  })
})
