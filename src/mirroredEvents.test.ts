// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { sanitizeEvents } from './sanitizeEvents'
import { analyzeWeek } from './rulesEngine'
import { whatIf } from './whatIf'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const ev = (id: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title: 'Design review',
  date: '2026-06-04',
  startTime: '14:00',
  endTime: '15:00',
  isAllDay: false,
  location: null,
  attendees: ['me@work.example', 'ana@work.example'],
  ...extra,
})

beforeEach(() => setStorage(createMemoryStorage()))

describe('the same event in two calendars counts once', () => {
  it('merges copies with the same uid', () => {
    const out = sanitizeEvents([ev('outlook-1', { uid: 'u1' }), ev('icloud-9', { uid: 'u1', attendees: [] })])
    expect(out).toHaveLength(1)
    expect(out[0].attendees).toHaveLength(2) // keeps the copy that knows more
  })

  it('merges copies from different calendars, whatever the title case or spacing', () => {
    const out = sanitizeEvents([
      ev('a', { calendarId: 'outlook' }),
      ev('b', { calendarId: 'icloud', title: 'design  REVIEW', attendees: [] }),
    ])
    expect(out).toHaveLength(1)
  })

  it('merges copies that share two people when nothing else identifies them', () => {
    expect(
      sanitizeEvents([ev('a'), ev('b', { attendees: ['ANA@work.example', 'me@work.example'] })]),
    ).toHaveLength(1)
  })

  it('never merges different uids, different times or different titles', () => {
    expect(sanitizeEvents([ev('a', { uid: 'u1' }), ev('b', { uid: 'u2' })])).toHaveLength(2)
    expect(sanitizeEvents([ev('a', { uid: 'u1' }), ev('b', { uid: 'u1', endTime: '15:30' })])).toHaveLength(2)
    expect(sanitizeEvents([ev('a', { uid: 'u1' }), ev('b', { uid: 'u1', title: 'Other' })])).toHaveLength(2)
    // Same calendar, same title and time, nobody in common: a real double booking, left alone.
    expect(
      sanitizeEvents([
        ev('a', { calendarId: 'c', attendees: ['me@work.example'] }),
        ev('b', { calendarId: 'c', attendees: ['me@work.example'] }),
      ]),
    ).toHaveLength(2)
  })

  it('keeps what either copy knows: a definite answer, details, location', () => {
    const [m] = sanitizeEvents([
      ev('a', { uid: 'u1', selfResponseStatus: 'needsAction', isPending: true }),
      ev('b', { uid: 'u1', selfResponseStatus: 'accepted', location: 'Room 4', attendees: [] }),
    ])
    expect(m.selfResponseStatus).toBe('accepted')
    expect(m.isPending).toBeUndefined()
    expect(m.location).toBe('Room 4')
  })

  it('a copy and its original are not double counted by the rules or the what-if', () => {
    const day = (copies: number) =>
      Array.from({ length: copies }, (_, i) =>
        ev(`e${i}`, { uid: 'u1', startTime: '09:00', endTime: '12:00' }),
      )
    const once = whatIf(day(1), { date: '2026-06-04', startTime: '16:00', endTime: '17:00' })
    const twice = whatIf(day(2), { date: '2026-06-04', startTime: '16:00', endTime: '17:00' })
    expect(twice.rules).toEqual(once.rules)
    expect(twice.conflicts).toEqual(once.conflicts)
    const flags = (n: number) =>
      analyzeWeek(day(n))
        .days.flatMap(d => d.flags.map(f => f.ruleId))
        .sort()
    expect(flags(2)).toEqual(flags(1))
  })

  it('three copies and an overnight event still work', () => {
    expect(
      sanitizeEvents([ev('a', { uid: 'u' }), ev('b', { uid: 'u' }), ev('c', { uid: 'u' })]),
    ).toHaveLength(1)
    const night = { uid: 'n', startTime: '23:00', endTime: '01:00' }
    expect(sanitizeEvents([ev('a', night), ev('b', night)]).map(e => e.date)).toEqual([
      '2026-06-04',
      '2026-06-05',
    ])
  })
})
