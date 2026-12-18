// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { classifyEvent } from './eventInference'
import { classQuestions } from './classQuestions'
import type { CalendarEvent } from './types'

const ev = (title: string, x: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: title,
  title,
  date: '2026-06-02',
  startTime: '10:00',
  endTime: '11:00',
  isAllDay: false,
  location: null,
  attendees: ['me@example.com'],
  ...x,
})
const two = ['me@example.com', 'ana@example.com']
const nature = (e: CalendarEvent) => classifyEvent(e, new Map(), new Map())

describe('what the calendar says, when the title says nothing', () => {
  it('a title that tells nothing stays unclassified, as before', () => {
    expect(nature(ev('Quokka plan', { attendees: two }))).toBeNull()
    expect(nature(ev('Zorbing', { startTime: '19:00', endTime: '20:00' }))).toBeNull()
  })

  it('focusTime from the calendar is deep work with high confidence', () => {
    const n = nature(ev('Quokka', { eventType: 'focusTime' }))
    expect(n).toMatchObject({ class: 'deep-work', confidence: 'high', assumption: false })
    expect(n?.signals[0]).toBe('calendar:focus-time')
  })

  it('a pair with a call link is a meeting; without one it is still a coin toss', () => {
    const withLink = nature(
      ev('Quokka', { attendees: two, location: 'https://meet.google.com/abc-defg-hij' }),
    )
    expect(withLink).toMatchObject({ class: 'collaborative', confidence: 'medium', assumption: true })
    expect(withLink?.signals[0]).toBe('context:video-link')
    expect(nature(ev('Quokka', { attendees: two }))).toBeNull()
  })

  it('a link in the description counts too', () => {
    const e = ev('Quokka', { attendees: two, description: 'Join: https://us02web.zoom.us/j/123' })
    expect(nature(e)?.class).toBe('collaborative')
  })

  it('a guest from outside makes a pair a meeting', () => {
    const e = ev('Quokka', {
      attendees: two,
      attendeeDetails: [{ name: 'ana', optional: false, responseStatus: 'accepted', isExternal: true }],
    })
    expect(nature(e)).toMatchObject({ class: 'collaborative', assumption: true })
  })

  it('a link with nobody else is not a meeting', () => {
    expect(nature(ev('Quokka', { location: 'https://zoom.us/j/1' }))).toBeNull()
  })

  it.each([
    ['Munich Airport, Terminal 2', 'travel'],
    ['Aeroporto de Guarulhos', 'travel'],
    ['Smart Fit Academia', 'recovery'],
    ['Clínica São Lucas', 'personal'],
  ] as const)('a place that names a class: %s is %s, as an assumption', (location, cls) => {
    const n = nature(ev('Quokka', { location }))
    expect(n).toMatchObject({ class: cls, confidence: 'medium', assumption: true })
  })

  it('an ordinary address says nothing', () => {
    expect(nature(ev('Quokka', { location: '12 Main Street, Springfield' }))).toBeNull()
  })

  it('a timed out-of-office event is personal, as an assumption', () => {
    expect(nature(ev('Quokka', { eventType: 'outOfOffice' }))).toMatchObject({
      class: 'personal',
      assumption: true,
    })
  })

  it('the title still wins over the surroundings', () => {
    const e = ev('Lunch with Ana', { attendees: two, location: 'Munich Airport' })
    expect(nature(e)?.class).toBe('social')
    expect(nature(ev('Weekly sync', { location: 'Smart Fit Academia', attendees: two }))?.class).toBe(
      'collaborative',
    )
  })

  it('a correction by the person still wins over everything', () => {
    const e = ev('Quokka', { eventType: 'focusTime' })
    expect(classifyEvent(e, new Map([['quokka', 'social']]), new Map())?.class).toBe('social')
  })
})

describe('fewer questions when the surroundings answer', () => {
  it('Lyra does not ask about an event the calendar already explained', () => {
    const week = [ev('Quokka', { eventType: 'focusTime' }), ev('Zorbing plan', { date: '2026-06-03' })]
    expect(classQuestions(week).map(q => q.title)).toEqual(['Zorbing plan'])
  })
})
