import { analyzeWeek, type CalendarEvent } from './rulesEngine'
import { MAX_ATTENDEES, MAX_DESCRIPTION, MAX_EVENTS, MAX_TEXT, sanitizeEvents } from './sanitizeEvents'
import { preScanWeek } from './calendarPreScan'

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'a',
  title: 'Planning',
  date: '2026-12-07',
  startTime: '09:00',
  endTime: '10:00',
  location: null,
  attendees: [],
  ...o,
})

describe('sanitizeEvents', () => {
  it('splits events that cross midnight into two days', () => {
    const out = sanitizeEvents([ev({ startTime: '22:00', endTime: '01:00' })])
    expect(out.map(e => [e.id, e.date, e.startTime, e.endTime])).toEqual([
      ['a', '2026-12-07', '22:00', '24:00'],
      ['a+1d', '2026-12-08', '00:00', '01:00'],
    ])
  })

  it('rolls the continuation over month and year ends', () => {
    const [, next] = sanitizeEvents([ev({ date: '2026-12-31', startTime: '23:00', endTime: '00:30' })])
    expect(next.date).toBe('2027-01-01')
  })

  it('keeps ids unique when an overnight event recurs', () => {
    const out = sanitizeEvents([
      ev({ date: '2026-12-07', startTime: '22:00', endTime: '01:00' }),
      ev({ date: '2026-12-08', startTime: '22:00', endTime: '01:00' }),
    ])
    expect(new Set(out.map(e => e.id)).size).toBe(out.length)
  })

  it('counts each day only for the minutes that fall on it', () => {
    const r = analyzeWeek([ev({ startTime: '22:00', endTime: '01:00' })])
    const minutes = Object.fromEntries(r.days.map(d => [d.date, d.totalWorkMinutes]))
    expect(minutes).toEqual({ '2026-12-07': 120, '2026-12-08': 60 })
  })

  it('drops events with malformed times or dates', () => {
    const bad = [
      ev({ id: '1', startTime: '9am', endTime: '10am' }),
      ev({ id: '2', startTime: '25:00' }),
      ev({ id: '3', date: '07/12/2026' }),
      ev({ id: '4', date: '2026-13-45' }),
    ]
    expect(sanitizeEvents(bad)).toEqual([])
    const r = analyzeWeek(bad)
    expect(Number.isNaN(r.days[0]?.totalWorkMinutes ?? 0)).toBe(false)
  })

  it('fills in missing attendees and location instead of crashing the rules', () => {
    const loose = ev({ attendees: undefined as unknown as string[], location: undefined as unknown as null })
    const [e] = sanitizeEvents([loose])
    expect(e.attendees).toEqual([])
    expect(e.location).toBeNull()
    expect(() => analyzeWeek([loose])).not.toThrow()
  })

  it('drops attendees that are not strings', () => {
    const [e] = sanitizeEvents([ev({ attendees: ['a@x.com', 7, null] as unknown as string[] })])
    expect(e.attendees).toEqual(['a@x.com'])
  })

  it('keeps all-day events with valid times, and valid timed events, untouched', () => {
    const list = [ev({ id: 'x', isAllDay: true, startTime: '00:00', endTime: '24:00' }), ev({ id: 'y' })]
    expect(sanitizeEvents(list)).toEqual(list)
  })

  it('fills in empty times on an all-day event', () => {
    const [out] = sanitizeEvents([ev({ id: 'x', isAllDay: true, startTime: '', endTime: '' })])
    expect([out.startTime, out.endTime]).toEqual(['00:00', '24:00'])
  })
})

describe('tinyld fallback', () => {
  it('is available on the very first synchronous call', () => {
    const langs = preScanWeek([ev({ title: 'Lunch with Maria and the team' })]).events[0].detectedLanguages
    expect(langs).toEqual(['en'])
  })
})

describe('recurring events that share one id', () => {
  const occ = (date: string, o: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id: 'series-1',
    title: 'Standup',
    date,
    startTime: '09:00',
    endTime: '09:30',
    location: null,
    attendees: [],
    ...o,
  })

  it('leaves unique ids untouched', () => {
    const input = [occ('2026-06-01', { id: 'a' }), occ('2026-06-02', { id: 'b' })]
    expect(sanitizeEvents(input).map(e => e.id)).toEqual(['a', 'b'])
  })

  it('gives every occurrence of a reused id its own id', () => {
    const ids = sanitizeEvents([occ('2026-06-01'), occ('2026-06-02'), occ('2026-06-03')]).map(e => e.id)
    expect(ids).toEqual([
      'series-1@2026-06-01T09:00',
      'series-1@2026-06-02T09:00',
      'series-1@2026-06-03T09:00',
    ])
    expect(new Set(ids).size).toBe(3)
  })

  it('does not depend on the order the events arrive in', () => {
    const a = [
      occ('2026-06-01'),
      occ('2026-06-02'),
      occ('2026-06-02', { startTime: '15:00', endTime: '15:30' }),
    ]
    const forward = sanitizeEvents(a)
      .map(e => `${e.date}${e.startTime}=${e.id}`)
      .sort()
    const backward = sanitizeEvents([...a].reverse())
      .map(e => `${e.date}${e.startTime}=${e.id}`)
      .sort()
    expect(backward).toEqual(forward)
  })

  it('still separates exact duplicates', () => {
    const ids = sanitizeEvents([occ('2026-06-01'), occ('2026-06-01')]).map(e => e.id)
    expect(ids).toEqual(['series-1@2026-06-01T09:00', 'series-1@2026-06-01T09:00#2'])
  })

  it('handles all-day occurrences', () => {
    const ids = sanitizeEvents([
      occ('2026-06-01', { isAllDay: true }),
      occ('2026-06-02', { isAllDay: true }),
    ]).map(e => e.id)
    expect(ids).toEqual(['series-1@2026-06-01', 'series-1@2026-06-02'])
  })

  it('keeps a recurring meeting from being merged into one in the analysis', () => {
    // Same id on two different days: each day must keep its own load.
    const day = (date: string): CalendarEvent[] =>
      ['09:00', '11:00', '13:00', '15:00'].map(startTime => ({
        id: 'series-1',
        title: 'Workshop',
        date,
        startTime,
        endTime: `${String(Number(startTime.slice(0, 2)) + 2).padStart(2, '0')}:00`,
        location: null,
        attendees: ['a@x.com', 'b@x.com'],
      }))
    const week = analyzeWeek([...day('2026-06-01'), ...day('2026-06-02')])
    expect(week.days.map(d => d.events.length)).toEqual([4, 4])
  })
})

describe('sanitizeEvents: endDate', () => {
  const span = (o: Partial<CalendarEvent>) =>
    sanitizeEvents([ev({ startTime: '20:00', endTime: '09:00', ...o })]).map(e => [
      e.id,
      e.date,
      e.startTime,
      e.endTime,
    ])

  it('splits a multi-day event into one piece per day', () => {
    expect(span({ endDate: '2026-12-09' })).toEqual([
      ['a', '2026-12-07', '20:00', '24:00'],
      ['a+1d', '2026-12-08', '09:00', '18:00'],
      ['a+2d', '2026-12-09', '00:00', '09:00'],
    ])
  })

  it('treats endDate the same as the implicit next day for overnight events', () => {
    expect(span({ endDate: '2026-12-08' })).toEqual(span({}))
  })

  it('ignores an endDate that is invalid or before the start', () => {
    expect(span({ endDate: 'soon' })).toEqual(span({}))
    expect(span({ endDate: '2026-12-01' })).toEqual(span({}))
  })

  it('keeps a same-day event whole when endDate equals date', () => {
    const out = sanitizeEvents([ev({ endDate: '2026-12-07' })])
    expect(out).toHaveLength(1)
    expect(out[0].endDate).toBeUndefined()
  })

  it('cuts very long spans at 14 days', () => {
    const out = span({ endDate: '2027-06-01' })
    expect(out).toHaveLength(14)
    expect(out[13][3]).toBe('18:00')
  })

  it('is idempotent', () => {
    const once = sanitizeEvents([ev({ startTime: '20:00', endTime: '09:00', endDate: '2026-12-09' })])
    expect(sanitizeEvents(once)).toEqual(once)
  })

  it('leaves all-day events alone', () => {
    const out = sanitizeEvents([ev({ isAllDay: true, endDate: '2026-12-10' })])
    expect(out).toHaveLength(1)
  })
})

it('accepts 24:00 as an end time but not as a start time', () => {
  expect(sanitizeEvents([ev({ endTime: '24:00' })])).toHaveLength(1)
  expect(sanitizeEvents([ev({ startTime: '24:00' })])).toHaveLength(0)
})

it('counts the working day of a multi-day timed event on each day it falls on, not the night', () => {
  const r = analyzeWeek([
    ev({ title: 'Offsite', startTime: '09:00', endTime: '17:00', endDate: '2026-12-09' }),
  ])
  expect(r.days.map(d => [d.date, d.totalWorkMinutes])).toEqual([
    ['2026-12-07', 540],
    ['2026-12-08', 540],
    ['2026-12-09', 480],
  ])
})

describe('sanitizeEvents: events of a day or more', () => {
  const pieces = (o: Partial<CalendarEvent>) =>
    sanitizeEvents([ev(o)]).map(e => [e.id, e.date, e.startTime, e.endTime])

  it('keeps the working day in the middle, from the start to 18:00 on day one and from 09:00 on the last', () => {
    expect(pieces({ startTime: '10:00', endTime: '15:00', endDate: '2026-12-09' })).toEqual([
      ['a', '2026-12-07', '10:00', '18:00'],
      ['a+1d', '2026-12-08', '09:00', '18:00'],
      ['a+2d', '2026-12-09', '09:00', '15:00'],
    ])
  })

  it('an event that starts after 18:00 runs to midnight on day one', () => {
    expect(pieces({ startTime: '20:00', endTime: '21:00', endDate: '2026-12-08' })[0]).toEqual([
      'a',
      '2026-12-07',
      '20:00',
      '24:00',
    ])
  })

  it('an overnight event shorter than a day is still split at midnight, as before', () => {
    expect(pieces({ startTime: '22:00', endTime: '10:00', endDate: '2026-12-08' })).toEqual([
      ['a', '2026-12-07', '22:00', '24:00'],
      ['a+1d', '2026-12-08', '00:00', '10:00'],
    ])
  })

  it('is idempotent', () => {
    const once = sanitizeEvents([ev({ startTime: '10:00', endTime: '15:00', endDate: '2026-12-09' })])
    expect(sanitizeEvents(once)).toEqual(once)
  })
})

describe('sanitizeEvents: malformed optional fields (found by the fuzz test)', () => {
  it('drops an attendeeDetails that is not a list instead of crashing the rules', () => {
    const bad = ev({ attendeeDetails: 'everyone' as unknown as CalendarEvent['attendeeDetails'] })
    expect(sanitizeEvents([bad])[0].attendeeDetails).toBeUndefined()
    expect(() => analyzeWeek([bad])).not.toThrow()
  })

  it('keeps only well-formed attendeeDetails entries and defaults the rest', () => {
    const e = ev({
      attendeeDetails: [
        null,
        7,
        { name: 'Ana', responseStatus: 'maybe', isExternal: 'yes' },
      ] as unknown as CalendarEvent['attendeeDetails'],
    })
    expect(sanitizeEvents([e])[0].attendeeDetails).toEqual([
      { name: 'Ana', optional: false, responseStatus: 'needsAction', isExternal: false },
    ])
  })

  it('gives an all-day event usable times when its own are missing or malformed', () => {
    const e = ev({
      isAllDay: true,
      startTime: undefined as unknown as string,
      endTime: null as unknown as string,
    })
    const [out] = sanitizeEvents([e])
    expect([out.startTime, out.endTime]).toEqual(['00:00', '24:00'])
    expect(() => analyzeWeek([e])).not.toThrow()
  })

  it('leaves valid all-day times alone', () => {
    const [out] = sanitizeEvents([ev({ isAllDay: true, startTime: '09:00', endTime: '17:00' })])
    expect([out.startTime, out.endTime]).toEqual(['09:00', '17:00'])
  })
})

describe('sanitizeEvents: size limits (invites come from other people)', () => {
  it('cuts long text, keeps the rest of the event as it was', () => {
    const huge = 'x'.repeat(200_000)
    const [out] = sanitizeEvents([
      ev({ title: huge, location: huge, description: huge, uid: huge, id: huge, attendees: [huge, 'ana'] }),
    ])
    expect(out.title).toHaveLength(MAX_TEXT)
    expect(out.location).toHaveLength(MAX_TEXT)
    expect(out.description).toHaveLength(MAX_DESCRIPTION)
    expect(out.uid).toHaveLength(MAX_TEXT)
    expect(out.attendees[0]).toHaveLength(MAX_TEXT)
    expect(out.attendees[1]).toBe('ana')
    expect([out.date, out.startTime, out.endTime]).toEqual(['2026-12-07', '09:00', '10:00'])
  })

  it('caps a guest list but a huge meeting still counts as a large one', () => {
    const people = Array.from({ length: 50_000 }, (_, i) => `p${i}@example.com`)
    const [out] = sanitizeEvents([ev({ attendees: people })])
    expect(out.attendees).toHaveLength(MAX_ATTENDEES)
    expect(out.attendees.length).toBeGreaterThan(50)
  })

  it('reads at most MAX_EVENTS events, the first ones, and stays fast', () => {
    const many = Array.from({ length: MAX_EVENTS + 500 }, (_, i) => ev({ id: `e${i}`, title: `Sync ${i}` }))
    const started = performance.now()
    const out = sanitizeEvents(many)
    expect(out.length).toBeLessThanOrEqual(MAX_EVENTS)
    expect(out.some(e => e.title === 'Sync 0')).toBe(true)
    expect(out.some(e => e.title === `Sync ${MAX_EVENTS + 100}`)).toBe(false)
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it('an enormous title no longer stalls a whole analysis', () => {
    const started = performance.now()
    analyzeWeek([ev({ title: 'ab '.repeat(100_000) })])
    expect(performance.now() - started).toBeLessThan(500)
  })

  it('drops wrongly typed optional fields instead of passing them on', () => {
    const [out] = sanitizeEvents([ev({ description: 5 as unknown as string, uid: {} as unknown as string })])
    expect(out.description).toBeUndefined()
    expect(out.uid).toBeUndefined()
  })
})
