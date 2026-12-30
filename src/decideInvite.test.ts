import { beforeEach, describe, expect, it } from 'vitest'
import { decideInvite } from './decideInvite'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'

const event = (
  title: string,
  startTime: string,
  endTime: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id: title,
  title,
  date: TUE,
  startTime,
  endTime,
  location: null,
  attendees: ['me', 'a', 'b'],
  isOrganizer: false,
  selfResponseStatus: 'accepted',
  ...extra,
})
const invite = (startTime: string, endTime: string, extra: Partial<CalendarEvent> = {}) =>
  event('Partner intro', startTime, endTime, { selfResponseStatus: 'needsAction', ...extra })
const answer = (week: CalendarEvent[], options = {}) => decideInvite(week, 'Partner intro', options)
const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)

beforeEach(() => setStorage(createMemoryStorage()))

describe('decideInvite', () => {
  it('answers only an open invite with a time', () => {
    expect(answer([event('Partner intro', '10:00', '11:00')])).toBeNull() // already accepted
    expect(answer([])).toBeNull()
    expect(answer([invite('10:00', '11:00', { isAllDay: true })])).toBeNull()
    expect(answer([invite('10:00', '11:00')], { notBefore: `${TUE}T10:30` })).toBeNull()
    expect(answer([invite('10:00', '11:00')], { notBefore: 'soon' })).toBeNull()
  })

  it('accepts what fits, even when it is optional', () => {
    expect(answer([invite('10:00', '11:00', { isOptional: true })])).toMatchObject({
      answer: 'accept',
      reasons: ['fits', 'optional'],
      times: [],
    })
  })

  it('declines what costs something and does not need the person', () => {
    const busy = event('Budget call', '10:00', '11:00')
    expect(answer([busy, invite('10:00', '11:00', { isOptional: true })])?.answer).toBe('decline')
    const audience = answer([busy, invite('10:00', '11:00', { attendees: people(40) })])
    expect(audience).toMatchObject({ answer: 'decline', reasons: ['overlaps', 'new_alert', 'big_audience'] })
  })

  it('moves the person’s own block before writing to anybody', () => {
    const own = event('Expense report', '10:00', '11:00', { attendees: [], isOrganizer: true })
    const decision = answer([own, invite('10:00', '11:00')])!
    expect(decision.answer).toBe('make_room')
    expect(decision.room?.changes).toMatchObject([{ kind: 'move', title: 'Expense report' }])
    expect(decision.times.length).toBeGreaterThan(0) // the other way stays open
  })

  it('makes room only in the ways it is told', () => {
    const maybe = event('Brand sync', '10:00', '11:00', { selfResponseStatus: 'tentative' })
    const week = [maybe, invite('10:00', '11:00', { attendees: people(12) })]
    expect(answer(week)).toMatchObject({ answer: 'make_room', room: { changes: [{ kind: 'decline' }] } })
    expect(answer(week, { kinds: ['move', 'shorten'] })?.answer).toBe('your_call')
  })

  it('asks for another time before moving a big meeting', () => {
    const own = event('Quarter planning', '10:00', '11:00', { attendees: people(7), isOrganizer: true })
    const decision = answer([own, invite('10:00', '10:30', { attendees: people(2) })])!
    expect(decision.answer).toBe('propose')
    for (const { slot, verdict } of decision.times) {
      expect(verdict).toBe('clean')
      expect(`${slot.date} ${slot.startTime}`).not.toBe(`${TUE} 10:00`)
    }
  })

  it('never makes room by moving the dentist', () => {
    const decision = answer([
      event('Dentist', '10:00', '11:00', { attendees: [], isOrganizer: true }),
      invite('10:00', '11:00'),
    ])!
    expect(decision).toMatchObject({ answer: 'propose', reasons: ['cannot_be_there'] })
    expect(decision.room).toBeUndefined()
  })

  it('offers no time that has passed', () => {
    const decision = answer([event('Budget call', '10:00', '11:00'), invite('10:00', '11:00')], {
      notBefore: `${TUE}T09:30`,
    })!
    expect(decision.times.length).toBeGreaterThan(0)
    for (const { slot } of decision.times)
      expect(`${slot.date}T${slot.startTime}` >= `${TUE}T09:30`).toBe(true)
  })

  it('mentions another open invite at the same time, without counting it as busy', () => {
    const other = event('Podcast', '10:00', '11:00', { selfResponseStatus: 'needsAction' })
    expect(answer([other, invite('10:00', '11:00')])).toMatchObject({
      answer: 'accept',
      reasons: ['fits', 'other_invite'],
    })
  })
})
