// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EN_COPY, PT_BR_COPY, type Copy } from './copy'
import { describeComparison, describeImpact } from './whatIfText'
import { isAwayDay } from './eventPredicates'
import { compareSlots, whatIf } from './whatIf'
import { toShareable } from './whatIfShare'
import type { CalendarEvent } from './types'

const MON = '2026-06-01'
const TUE = '2026-06-02'
const WED = '2026-06-03'
const THU = '2026-06-04'
const FRI = '2026-06-05'

const allDay = (title: string, date: string, x: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: `${title}-${date}`,
  title,
  date,
  startTime: '00:00',
  endTime: '24:00',
  isAllDay: true,
  location: null,
  attendees: ['me@example.com'],
  ...x,
})
const at = (date: string, startTime = '10:00', endTime = '10:30') => ({ date, startTime, endTime })

describe('which all-day events mean "I am away"', () => {
  it.each([
    'Out of office',
    'OOO',
    'Company holiday',
    'Vacation',
    'PTO',
    'Day off',
    'Offline Friday',
    'Digital detox',
    'Férias',
    'Feriado',
    'Folga',
    'Fora do escritório',
    'Atestado',
  ])('"%s" is', title => {
    expect(isAwayDay(allDay(title, TUE))).toBe(true)
  })

  it.each([
    'Sprint 12',
    'Mom’s birthday',
    'Quarter end',
    'Deadline: report',
    'Team offsite',
    'Aniversário da Ana',
  ])('"%s" is not', title => {
    expect(isAwayDay(allDay(title, TUE))).toBe(false)
  })

  it('the calendar’s own type wins over the title', () => {
    expect(isAwayDay(allDay('Back soon', TUE, { eventType: 'outOfOffice' }))).toBe(true)
    expect(isAwayDay(allDay('Holiday gift ideas', TUE, { eventType: 'birthday' }))).toBe(false)
    expect(isAwayDay(allDay('Vacation', TUE, { eventType: 'default' }))).toBe(true)
  })

  it('only an all-day event marks a day; a timed "OOO" is an ordinary event', () => {
    expect(isAwayDay({ ...allDay('OOO', TUE), isAllDay: false, startTime: '14:00', endTime: '16:00' })).toBe(
      false,
    )
  })
})

describe('a time on a day marked away', () => {
  it('is blocked, whatever the hour, and says why', () => {
    for (const hour of [
      ['08:00', '08:30'],
      ['10:00', '10:30'],
      ['19:30', '20:00'],
    ]) {
      const impact = whatIf([allDay('Out of office', TUE)], at(TUE, hour[0], hour[1]))
      expect(impact.verdict).toBe('blocked')
      expect(impact.conflicts).toEqual([
        {
          id: `Out of office-${TUE}`,
          title: 'Out of office',
          startTime: '00:00',
          endTime: '24:00',
          movable: false,
          allDay: true,
        },
      ])
    }
  })

  it('does not touch the days around it, or the same day without the event', () => {
    const week = [allDay('Out of office', TUE)]
    expect(whatIf(week, at(MON)).verdict).toBe('clean')
    expect(whatIf(week, at(WED)).verdict).toBe('clean')
    expect(whatIf([], at(TUE)).verdict).toBe('clean')
  })

  it('a day-long event that is not an absence changes nothing (as before)', () => {
    expect(whatIf([allDay('Sprint 12', TUE)], at(TUE)).verdict).toBe('clean')
    expect(whatIf([allDay('Mom’s birthday', TUE)], at(TUE)).verdict).toBe('clean')
  })

  it('covers every day of a several-day absence, the last one included, and no more', () => {
    const week = [allDay('Vacation', TUE, { endDate: THU })]
    expect(whatIf(week, at(MON)).verdict).toBe('clean')
    for (const day of [TUE, WED, THU]) expect(whatIf(week, at(day)).verdict).toBe('blocked')
    expect(whatIf(week, at(FRI)).verdict).toBe('clean')
  })

  it('a declined absence is not an absence', () => {
    expect(whatIf([allDay('Out of office', TUE, { selfResponseStatus: 'declined' })], at(TUE)).verdict).toBe(
      'clean',
    )
  })

  it('leaves the best time on another day, and none when every time is away', () => {
    const week = [allDay('Out of office', TUE)]
    const both = compareSlots(week, [at(TUE), at(WED)])
    expect(both.best?.slot.date).toBe(WED)
    expect(both.ranked.map(i => i.verdict)).toEqual(['clean', 'blocked'])
    expect(compareSlots(week, [at(TUE, '09:00', '09:30'), at(TUE, '15:00', '15:30')]).best).toBeNull()
  })
})

describe('what is said about it', () => {
  const week = [allDay('Out of office', TUE)]

  it('says the day is marked away, in English and Portuguese', () => {
    expect(describeImpact(whatIf(week, at(TUE)), EN_COPY).reasons).toEqual([
      '"Out of office" marks the whole day as away.',
    ])
    expect(describeImpact(whatIf(week, at(TUE)), PT_BR_COPY).reasons).toEqual([
      '"Out of office" marca o dia inteiro como ausência.',
    ])
    expect(describeComparison(compareSlots(week, [at(TUE)]), EN_COPY).slots[0].headline).toContain(
      'runs into something you treat as fixed',
    )
  })

  it('a catalog written before this wording gets English', () => {
    const old: Copy = {
      ...PT_BR_COPY,
      whatIf: { ...PT_BR_COPY.whatIf!, reasons: { ...PT_BR_COPY.whatIf!.reasons, awayDay: undefined } },
    }
    expect(describeImpact(whatIf(week, at(TUE)), old).reasons).toEqual([
      '"Out of office" marks the whole day as away.',
    ])
  })

  it('an outside assistant is told "blocked" and nothing about why', () => {
    const shared = toShareable(compareSlots(week, [at(TUE), at(WED)]))
    expect(shared.slots.map(s => s.status)).toEqual(['free', 'blocked'])
    const text = JSON.stringify(shared)
    expect(text).not.toContain('Out of office')
    expect(text).not.toContain('away')
    expect(shared.mayBook).toBe(false)
  })
})
