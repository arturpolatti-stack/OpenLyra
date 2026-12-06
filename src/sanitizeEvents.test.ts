import { analyzeWeek, type CalendarEvent } from './rulesEngine'
import { sanitizeEvents } from './sanitizeEvents'
import { preScanWeek } from './calendarPreScan'

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'a', title: 'Planning', date: '2026-12-07', startTime: '09:00', endTime: '10:00',
  location: null, attendees: [], ...o,
})

describe('sanitizeEvents', () => {
  it('clamps events that cross midnight to the end of the day', () => {
    const [e] = sanitizeEvents([ev({ startTime: '22:00', endTime: '01:00' })])
    expect(e.endTime).toBe('24:00')
  })

  it('never yields negative work minutes for overnight events', () => {
    const r = analyzeWeek([ev({ startTime: '22:00', endTime: '01:00' })])
    expect(r.days[0].totalWorkMinutes).toBe(120)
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
