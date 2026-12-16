// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EN_COPY, PT_BR_COPY, type Copy } from './copy'
import { describeImpact } from './whatIfText'
import { isAwayDay, isLongAllDay } from './eventPredicates'
import { compareSlots, whatIf } from './whatIf'
import type { CalendarEvent } from './types'

const allDay = (
  title: string,
  date: string,
  endDate: string,
  x: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id: title,
  title,
  date,
  endDate,
  startTime: '00:00',
  endTime: '24:00',
  isAllDay: true,
  location: null,
  attendees: ['me@example.com'],
  ...x,
})
const at = (date: string) => ({ date, startTime: '10:00', endTime: '10:30' })
const conference = allDay('Conference', '2026-06-02', '2026-06-04')

describe('isLongAllDay', () => {
  it('is a several-day all-day event that is not an absence', () => {
    expect(isLongAllDay(conference)).toBe(true)
    expect(isLongAllDay(allDay('Trip to Berlin', '2026-06-02', '2026-06-05'))).toBe(true)
  })
  it('is not one for a single day, an absence, a timed event or a typed one', () => {
    expect(isLongAllDay(allDay('Conference', '2026-06-02', '2026-06-02'))).toBe(false)
    expect(isLongAllDay(allDay('Vacation', '2026-06-02', '2026-06-06'))).toBe(false)
    expect(isAwayDay(allDay('Vacation', '2026-06-02', '2026-06-06'))).toBe(true)
    expect(isLongAllDay({ ...conference, isAllDay: false })).toBe(false)
    expect(isLongAllDay({ ...conference, eventType: 'birthday' })).toBe(false)
  })
})

describe('whatIf over a conference or a trip', () => {
  it('costs on every day it covers, is movable, and never blocks', () => {
    for (const d of ['2026-06-02', '2026-06-03', '2026-06-04']) {
      const i = whatIf([conference], at(d))
      expect(i.verdict).toBe('costly')
      expect(i.conflicts).toEqual([
        expect.objectContaining({ id: 'Conference', movable: true, multiDay: true }),
      ])
    }
  })
  it('does not touch the days outside it', () => {
    expect(whatIf([conference], at('2026-06-05')).verdict).toBe('clean')
    expect(whatIf([conference], at('2026-06-01')).verdict).toBe('clean')
  })
  it('an absence still blocks, and a one-day all-day event still passes', () => {
    expect(whatIf([allDay('Vacation', '2026-06-02', '2026-06-04')], at('2026-06-03')).verdict).toBe('blocked')
    expect(whatIf([allDay('Team day', '2026-06-03', '2026-06-03')], at('2026-06-03')).verdict).toBe('clean')
  })
  it('ranks a day outside the conference first', () => {
    const c = compareSlots([conference], [at('2026-06-03'), at('2026-06-05')])
    expect(c.best?.slot.date).toBe('2026-06-05')
  })
  it('says it in both languages and falls back to English on an old catalog', () => {
    const i = whatIf([conference], at('2026-06-03'))
    expect(describeImpact(i, EN_COPY).reasons.join(' ')).toMatch(/over several days/)
    expect(describeImpact(i, PT_BR_COPY).reasons.join(' ')).toMatch(/por vários dias/)
    const old = {
      ...EN_COPY,
      whatIf: { ...EN_COPY.whatIf!, reasons: { ...EN_COPY.whatIf!.reasons, multiDay: undefined } },
    } as Copy
    expect(describeImpact(i, old).reasons.join(' ')).toMatch(/over several days/)
  })
})
