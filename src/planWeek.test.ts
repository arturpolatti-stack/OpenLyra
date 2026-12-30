import { beforeEach, describe, expect, it } from 'vitest'
import { recordChangeAnswer } from './changeMemory'
import { planWeek } from './planWeek'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const MON = '2026-06-01'
const WED = '2026-06-03'

const event = (
  title: string,
  date: string,
  startTime: string,
  endTime: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id: title,
  title,
  date,
  startTime,
  endTime,
  location: null,
  attendees: ['me', 'a'],
  isOrganizer: true,
  selfResponseStatus: 'accepted',
  ...extra,
})
const theirs = { isOrganizer: false }

const twoClashes = () => [
  event('Portfolio talk', MON, '10:00', '11:00'),
  event('Finance call', MON, '10:00', '11:00', theirs),
  event('Copy check', WED, '15:00', '16:00'),
  event('Vendor call', WED, '15:00', '16:00', theirs),
]
const moved = (week: CalendarEvent[], options = {}) =>
  planWeek(week, options)
    ?.steps.map(s => s.title)
    .sort()

beforeEach(() => setStorage(createMemoryStorage()))

describe('planWeek', () => {
  it('has nothing to say about a clear week or options it cannot use', () => {
    expect(planWeek([event('Sync', MON, '10:00', '11:00')])).toBeNull()
    expect(planWeek(twoClashes(), { maxChanges: 0 })).toBeNull()
    expect(planWeek(twoClashes(), { maxChanges: 7 })).toBeNull()
    expect(planWeek(twoClashes(), { stepMin: 1 })).toBeNull()
    expect(planWeek(twoClashes(), { notBefore: 'soon' })).toBeNull()
  })

  it('settles every alert, and says which step is for which', () => {
    const plan = planWeek(twoClashes())!
    expect(plan.alerts).toEqual({ before: 2, after: 0 })
    expect(plan.left).toEqual([])
    expect(plan.clearedFlags.map(c => c.date).sort()).toEqual([MON, WED])
    expect(plan.steps.map(s => [s.title, s.for.date]).sort()).toEqual([
      ['Copy check', WED],
      ['Portfolio talk', MON],
    ])
  })

  it('stops at the number of changes allowed, and says what one more would settle', () => {
    const plan = planWeek(twoClashes(), { maxChanges: 1 })!
    expect(plan.steps).toHaveLength(1)
    expect(plan.left).toHaveLength(1)
    expect(plan.left[0]).toMatchObject({ why: 'limit', option: { effect: 'clears' }, held: [] })
  })

  it('leaves alone what it is told to keep, and says so', () => {
    const plan = planWeek(twoClashes(), { keep: ['Copy check'] })!
    expect(plan.steps.map(s => s.title)).toEqual(['Portfolio talk'])
    expect(plan.left[0].why).toBe('held')
    expect(plan.left[0].held).toContainEqual({ eventId: 'Copy check', title: 'Copy check', why: 'kept' })
  })

  it('leaves out days that are over', () => {
    const plan = planWeek(twoClashes(), { notBefore: '2026-06-02T09:00' })!
    expect(plan.alerts.before).toBe(1)
    expect(plan.steps.map(s => s.title)).toEqual(['Copy check'])
  })

  it('never asks somebody else for another time: that is not a step yet', () => {
    const week = twoClashes().map(e => ({ ...e, isOrganizer: false }))
    expect(planWeek(week, { kinds: ['ask', 'move'] })).toMatchObject({ steps: [], alerts: { after: 2 } })
  })

  it('does not ask many people to move for a warning', () => {
    const many = { attendees: Array.from({ length: 12 }, (_, i) => `p${i}`) }
    const plan = planWeek([
      event('Design guild', WED, '09:30', '11:30', many),
      event('Summit preparation', WED, '13:00', '14:30', many),
      event('Regional sync', WED, '15:30', '17:00', many),
    ])!
    expect(plan.steps).toEqual([])
    expect(plan.left[0]).toMatchObject({ why: 'costly', option: { effect: 'clears' } })
  })

  it('ends a late evening by moving the evening, not by emptying the afternoon', () => {
    const solo = { attendees: [] }
    const week = [
      event('Product workshop', MON, '09:00', '11:30', { ...theirs, attendees: ['a', 'b', 'c'] }),
      event('Quarterly report', MON, '13:30', '17:30', solo),
      event('Release notes', MON, '20:30', '22:00', solo),
    ]
    expect(moved(week)).toEqual(['Release notes'])
  })

  it('takes no credit for a gap left by one more meeting', () => {
    const big = { ...theirs, attendees: Array.from({ length: 12 }, (_, i) => `p${i}`) }
    const plan = planWeek([
      event('Mentoring', WED, '13:00', '14:00'),
      event('Legal call', WED, '13:00', '14:00', theirs),
      event('Annual audit', '2026-06-04', '09:00', '11:00', big),
      event('Audit follow-up', '2026-06-04', '11:00', '13:30', big),
    ])!
    expect(plan.steps).toMatchObject([{ title: 'Mentoring', to: { date: WED } }])
  })

  it('remembers what the person refused', () => {
    const [step] = planWeek(twoClashes())!.steps.filter(s => s.title === 'Copy check')
    recordChangeAnswer([step], 'refused')
    recordChangeAnswer([step], 'refused')
    expect(moved(twoClashes())).toEqual(['Portfolio talk'])
  })

  it('gives the same plan whatever the order of the events', () => {
    const plan = planWeek(twoClashes())
    expect(planWeek(twoClashes().reverse())!.steps.map(s => s.to)).toEqual(plan!.steps.map(s => s.to))
  })
})
