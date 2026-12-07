import { analyzeWeek, type CalendarEvent } from './rulesEngine'
import { sanitizeEvents } from './sanitizeEvents'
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

  it('keeps all-day events and valid events untouched', () => {
    const list = [ev({ id: 'x', isAllDay: true, startTime: '', endTime: '' }), ev({ id: 'y' })]
    expect(sanitizeEvents(list)).toEqual(list)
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
