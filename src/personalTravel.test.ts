import { beforeEach, describe, expect, it } from 'vitest'
import { analyzeWeek, PT_BR_COPY } from './index'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const OFFICE = 'Av. Paulista, 1000'
const CLINIC = 'Rua dos Pinheiros, 420'

const event = (
  title: string,
  startTime: string,
  endTime: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id: title,
  title,
  date: '2027-01-07',
  startTime,
  endTime,
  location: null,
  attendees: [],
  ...extra,
})
const meeting = (startTime: string, endTime: string, extra: Partial<CalendarEvent> = {}) =>
  event('Team sync', startTime, endTime, { location: OFFICE, attendees: ['a@co.com', 'b@co.com'], ...extra })
const transition = (events: CalendarEvent[]) =>
  analyzeWeek(events)
    .days.flatMap(day => day.flags)
    .find(flag => flag.ruleId === 'impossible_transition')

beforeEach(() => setStorage(createMemoryStorage()))

describe('travel to a personal commitment', () => {
  it.each(['Dentist appointment', 'Doctor appointment', 'Consulta médica', 'Pick up kids from school'])(
    'warns when there is no time to get to “%s”',
    title => {
      const flag = transition([
        meeting('13:00', '14:30'),
        event(title, '14:30', '15:30', { location: CLINIC }),
      ])
      expect(flag?.severity).toBe('critical')
      expect(flag?.eventIds).toEqual(['Team sync', title])
    },
  )

  it('warns on the way back too', () => {
    const flag = transition([
      event('Dentist', '13:00', '14:00', { location: CLINIC }),
      meeting('14:05', '15:00'),
    ])
    expect(flag?.severity).toBe('critical')
  })

  it.each([
    ['there is time', event('Dentist', '14:45', '15:30', { location: CLINIC })],
    ['the place is the same', event('Dentist', '14:30', '15:30', { location: OFFICE })],
    ['the appointment has no address', event('Dentist', '14:30', '15:30')],
    ['the appointment is online', event('Consulta médica', '14:30', '15:30', { location: 'Online' })],
    ['it is a meal', event('Lunch', '14:30', '15:30', { location: CLINIC })],
    ['it is a workout', event('Gym', '14:30', '15:30', { location: CLINIC })],
  ])('stays quiet when %s', (_, second) => {
    expect(transition([meeting('13:00', '14:30'), second])).toBeUndefined()
  })

  it('still sees two meetings that clash around a personal commitment', () => {
    const flag = transition([
      meeting('09:00', '12:00'),
      event('Dentist', '10:00', '10:30', { location: OFFICE }),
      event('Design sync', '12:05', '13:00', { location: CLINIC, attendees: ['a@co.com', 'b@co.com'] }),
    ])
    expect(flag?.eventIds).toEqual(['Team sync', 'Design sync'])
  })
})

describe('what gives way', () => {
  const dentist = event('Dentist', '14:30', '15:30', { location: CLINIC, isOrganizer: true })

  it('moves the meeting, even when the calendar says the person organises the dentist', () => {
    const { insight } = analyzeWeek([meeting('13:00', '14:30', { isOrganizer: false }), dentist])
    expect(insight.ruleId).toBe('impossible_transition')
    expect(insight.fix).toBe('Keep “Dentist” and move “Team sync”, so there is time to travel.')
  })

  it('says so in Portuguese', () => {
    const { insight } = analyzeWeek([meeting('13:00', '14:30'), dentist], { copy: PT_BR_COPY })
    expect(insight.fix).toBe('Mantenha “Dentist” e mova “Team sync”, para dar tempo de se deslocar.')
  })

  it('declines the meeting when the person is optional', () => {
    expect(analyzeWeek([meeting('13:00', '14:30', { isOptional: true }), dentist]).insight.fix).toMatch(
      /optional for “Team sync”/,
    )
  })

  it('asks about the meeting when it is fixed', () => {
    const attendees = Array.from({ length: 20 }, (_, i) => `u${i}@co.com`)
    expect(analyzeWeek([meeting('13:00', '14:30', { attendees }), dentist]).insight.fix).toMatch(
      /“Team sync” is fixed/,
    )
  })
})
