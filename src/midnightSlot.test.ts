// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EN_COPY } from './copy'
import { describeImpact } from './whatIfText'
import { compareSlots, whatIf } from './whatIf'
import { toShareable } from './whatIfShare'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'
const WED = '2026-06-03'
const ev = (id: string, title: string, date: string, startTime: string, endTime: string): CalendarEvent => ({
  id,
  title,
  date,
  startTime,
  endTime,
  isAllDay: false,
  location: null,
  attendees: ['me@example.com'],
})
const late = { date: TUE, endDate: WED, startTime: '23:00', endTime: '01:00' }

describe('a slot that runs past midnight', () => {
  it("is judged instead of throwing: a meeting that late is costly through the engine's own alert", () => {
    const i = whatIf([], late)
    expect(i.verdict).toBe('costly')
    expect(i.cost.newCritical).toBe(1)
    expect(i.conflicts).toEqual([])
  })

  it('overlaps an event on either side of midnight', () => {
    const before = whatIf([ev('a', 'Late call', TUE, '22:30', '23:30')], late)
    expect(before.conflicts.map(c => c.id)).toEqual(['a'])
    const after = whatIf([ev('b', 'Early call', WED, '00:30', '01:30')], late)
    expect(after.conflicts.map(c => c.id)).toEqual(['b'])
  })

  it('an away day on the second day blocks it', () => {
    const away: CalendarEvent = { ...ev('o', 'Out of office', WED, '00:00', '24:00'), isAllDay: true }
    expect(whatIf([away], late).verdict).toBe('blocked')
  })

  it('ending exactly at midnight is a same-day slot', () => {
    const i = whatIf([ev('b', 'Early call', WED, '00:00', '01:00')], { ...late, endTime: '00:00' })
    expect(i.conflicts).toEqual([])
  })

  it('endDate must be the very next day; without it, a backwards range still throws', () => {
    expect(() => whatIf([], { ...late, endDate: '2026-06-05' })).toThrow(RangeError)
    expect(() => whatIf([], { ...late, date: 'x' })).toThrow(RangeError)
    expect(() => whatIf([], { date: TUE, startTime: '23:00', endTime: '01:00' })).toThrow(RangeError)
  })

  it('compares and describes it, naming the second day', () => {
    const c = compareSlots([], [late, { date: TUE, startTime: '10:00', endTime: '10:30' }])
    expect(c.ranked).toHaveLength(2)
    expect(
      describeImpact(
        c.ranked.find(i => i.slot.endDate)!,
        EN_COPY,
      ).slot,
    ).toMatch(/23:00.*01:00/)
    const shared = toShareable(c).slots.find(s => s.endDate)
    expect(shared?.endDate).toBe(WED)
  })
})
