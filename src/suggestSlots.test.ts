// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { suggestSlots } from './suggestSlots'
import { compareSlots, whatIf } from './whatIf'
import { resetPersonRules, setPersonRules } from './personRules'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

// 2026-06-02 is a Tuesday, 2026-06-03 a Wednesday, 2026-06-04 a Thursday, 2026-06-06 a Saturday.
const ev = (id: string, date: string, startTime: string, endTime: string, title = id): CalendarEvent => ({
  id,
  title,
  date,
  startTime,
  endTime,
  isAllDay: false,
  location: null,
  attendees: ['me@example.com', 'a@example.com'],
})

beforeEach(() => {
  setStorage(createMemoryStorage())
  resetPersonRules()
})

describe('focusDays', () => {
  // Thursday: busy 09:00-16:00 with one block of 1h at 12:00 lunch window respected, one free 2h stretch 16:00-18:00 only.
  const thursday = [
    ev('m1', '2026-06-04', '09:00', '11:00'),
    ev('m2', '2026-06-04', '11:00', '12:00'),
    ev('m3', '2026-06-04', '13:00', '16:00'),
  ]
  const invite = { date: '2026-06-04', startTime: '16:00', endTime: '17:00' }

  it('by default the focus rule holds on every day', () => {
    expect(whatIf(thursday, invite).rules.find(r => r.rule === 'focus')?.caused).toBe(true)
  })

  it('the rule holds on the chosen days and is off on the others', () => {
    setPersonRules({ focusDays: [2, 4] }) // Tuesday and Thursday
    const thu = whatIf(thursday, invite)
    expect(thu.rules.find(r => r.rule === 'focus')).toMatchObject({ caused: true })
    expect(thu.cost.lostFocusMin).toBeGreaterThan(0)

    const wednesday = thursday.map(e => ({ ...e, date: '2026-06-03' }))
    const wed = whatIf(wednesday, { ...invite, date: '2026-06-03' })
    expect(wed.rules.find(r => r.rule === 'focus')).toMatchObject({ caused: false, off: true })
    expect(wed.cost.lostFocusMin).toBe(0)
  })

  it('is stored cleanly, sorted, and an empty list goes back to every day', () => {
    expect(setPersonRules({ focusDays: [4, 2, 4, 9 as number] }).focusDays).toBeUndefined() // one bad value: all ignored
    expect(setPersonRules({ focusDays: [4, 2, 4] }).focusDays).toEqual([2, 4])
    expect(setPersonRules({ focusDays: [] }).focusDays).toBeUndefined()
  })
})

describe('suggestSlots', () => {
  const day = (date: string) => [
    ev(`${date}-a`, date, '09:00', '12:00'),
    ev(`${date}-b`, date, '13:00', '14:00'),
  ]

  it('keeps the person focus window: with a 4h window wanted, only times outside it are suggested', () => {
    setPersonRules({ minFocusMin: 240 })
    const week = [
      ev('a', '2026-06-04', '09:00', '10:00'),
      ev('b', '2026-06-04', '10:30', '11:30'),
      ev('c', '2026-06-04', '13:00', '14:00'),
    ] // free: 11:30-13:00 and 14:00-18:00 (the only 4h window)
    const out = suggestSlots(week, { dates: ['2026-06-04'], durationMin: 30, stepMin: 30 })
    expect(out.length).toBeGreaterThan(0)
    for (const i of out) {
      expect(i.verdict).toBe('clean')
      expect(i.slot.endTime <= '14:00').toBe(true) // never inside 14:00-18:00
    }
  })

  it('returns real alternatives: no two overlap, at most `max`', () => {
    const out = suggestSlots([], { dates: ['2026-06-02', '2026-06-03'], durationMin: 60, max: 3 })
    expect(out).toHaveLength(3)
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i].slot
        const b = out[j].slot
        expect(a.date !== b.date || a.endTime <= b.startTime || b.endTime <= a.startTime).toBe(true)
      }
  })

  it('suggests nothing when nothing fits, and nothing on a non-work day', () => {
    const packed = [ev('x', '2026-06-04', '09:00', '18:00')]
    expect(suggestSlots(packed, { dates: ['2026-06-04'], durationMin: 60 })).toEqual([])
    expect(suggestSlots([], { dates: ['2026-06-06'], durationMin: 60 })).toEqual([]) // Saturday
  })

  it('every suggestion is what compareSlots says: clean', () => {
    const week = day('2026-06-04')
    const out = suggestSlots(week, { dates: ['2026-06-04'], durationMin: 30 })
    const again = compareSlots(
      week,
      out.map(o => o.slot),
    ).ranked
    expect(again.every(i => i.verdict === 'clean')).toBe(true)
  })

  it('respects the person rules, from and to, and the other calendars in the week', () => {
    setPersonRules({ minFocusMin: 180 })
    const week = [...day('2026-06-04'), ev('icloud', '2026-06-04', '16:00', '17:00', 'Dentist')]
    const out = suggestSlots(week, { dates: ['2026-06-04'], durationMin: 60, from: '14:00', to: '16:00' })
    for (const i of out) expect(i.slot.endTime <= '16:00' && i.slot.startTime >= '14:00').toBe(true)
  })

  it('ignores unusable requests without throwing', () => {
    for (const bad of [
      { dates: [], durationMin: 60 },
      { dates: ['nope'], durationMin: 60 },
      { dates: ['2026-06-04'], durationMin: 0 },
      { dates: ['2026-06-04'], durationMin: 60, stepMin: 1 },
      { dates: ['2026-06-04'], durationMin: 60, from: '25:00' },
      { dates: ['2026-06-04'], durationMin: 60, max: 0 },
    ])
      expect(suggestSlots([], bad)).toEqual([])
  })
})

describe('the first card: an Outlook invite cuts the last focus window, an iCloud commitment fills 16:00', () => {
  it('names the cost, and suggests a time that keeps the window and respects the other calendar', () => {
    setPersonRules({ focusDays: [2, 4], minFocusMin: 120 })
    const week = [
      ev('w1', '2026-06-04', '09:00', '11:30', 'Work: planning'),
      ev('w2', '2026-06-04', '12:00', '14:00', 'Work: review'),
      { ...ev('icloud', '2026-06-04', '16:00', '17:00', 'Dentist'), attendees: ['me@example.com'] }, // personal calendar
    ]
    const invite = { date: '2026-06-04', startTime: '14:00', endTime: '15:00' }
    const original = whatIf(week, invite)
    expect(original.verdict).toBe('costly')
    expect(original.rules.find(r => r.rule === 'focus')).toMatchObject({
      caused: true,
      before: 120,
      after: 60,
    })

    const out = suggestSlots(week, { dates: ['2026-06-04'], durationMin: 60 })
    expect(out.map(o => `${o.slot.startTime}-${o.slot.endTime}`)).toEqual(['17:00-18:00'])
  })
})
