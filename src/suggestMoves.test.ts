// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { suggestMoves, suggestPlan } from './suggestMoves'
import { analyzeWeek } from './rulesEngine'
import { whatIf } from './whatIf'
import { createMemoryStorage, getStorage, setStorage } from './storage'
import { resetPersonRules, setPersonRules } from './personRules'
import type { CalendarEvent } from './types'

const MON = '2026-06-01'
const TUE = '2026-06-02'

const ev = (
  id: string,
  startTime: string,
  endTime: string,
  more: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title: id,
  date: MON,
  startTime,
  endTime,
  location: null,
  attendees: ['me@example.com', 'a@example.com'],
  ...more,
})

/** Two meetings at the same hour: the headline is the double booking. */
const clash = (more: Partial<CalendarEvent> = {}) => [
  ev('Product sync', '10:00', '11:00', more),
  ev('Design sync', '10:00', '11:00', { attendees: ['me@example.com', 'a@example.com', 'b@example.com'] }),
]

beforeEach(() => {
  setStorage(createMemoryStorage())
  resetPersonRules()
})

describe('suggestMoves', () => {
  it('clears the headline with the event that has fewer people, as near as possible', () => {
    const [best] = suggestMoves(clash())
    expect(best).toMatchObject({ eventId: 'Product sync', effect: 'clears', others: 1 })
    expect(best.from).toEqual({ date: MON, startTime: '10:00', endTime: '11:00' })
    expect(best.to).toEqual({ date: MON, startTime: '09:00', endTime: '10:00' })
    expect(best.clearedFlags.map(c => c.flag.ruleId)).toContain('overcommitment')
  })

  it('offers different alternatives, at most `max`', () => {
    const moves = suggestMoves(clash(), { max: 2 })
    expect(moves).toHaveLength(2)
    expect(moves[0].to).not.toEqual(moves[1].to)
  })

  it('says nothing on a clear week', () => {
    expect(suggestMoves([ev('Team sync', '10:00', '11:00')])).toEqual([])
  })

  it('leaves alone what the person cannot move', () => {
    const others: Array<Partial<CalendarEvent>> = [
      { isOrganizer: false },
      { title: 'All hands' },
      { title: 'Dentist', attendees: [] },
      { title: 'Flight to Porto', attendees: [] },
    ]
    for (const more of others) {
      const ids = suggestMoves(clash(more), { max: 20 }).map(m => m.eventId)
      expect(ids, JSON.stringify(more)).not.toContain('Product sync')
    }
  })

  it('does not take "Training" for a train', () => {
    const ids = suggestMoves(clash({ title: 'Training' }), { max: 20 }).map(m => m.eventId)
    expect(ids).toContain('Product sync')
  })

  it('never lands on another event, an unanswered invite or a day away', () => {
    const week = [
      ...clash(),
      ev('Invite', '09:00', '10:00', { selfResponseStatus: 'needsAction', isPending: true }),
      ev('Holiday', '00:00', '24:00', { date: TUE, isAllDay: true, attendees: [] }),
    ]
    const moves = suggestMoves(week, { max: 20 })
    expect(moves.length).toBeGreaterThan(0)
    for (const { to } of moves) {
      expect(to.date).not.toBe(TUE)
      if (to.date === MON) expect(to.startTime >= '11:00', to.startTime).toBe(true)
    }
  })

  it('keeps the rules of the person', () => {
    setPersonRules({ dayStart: '10:00', noMeetingWindows: [{ start: '11:00', end: '14:00' }] })
    const [best] = suggestMoves(clash(), { sameDay: true })
    expect(best.to.startTime).toBe('14:00')
  })

  it('stays on the day when asked to', () => {
    const moves = suggestMoves(clash(), { sameDay: true, max: 20 })
    expect(new Set(moves.map(m => m.to.date))).toEqual(new Set([MON]))
  })

  it('moves nothing into the past, and nothing that has started', () => {
    const later = suggestMoves(clash(), { notBefore: `${MON}T09:40`, sameDay: true, max: 20 })
    expect(later.length).toBeGreaterThan(0)
    for (const m of later) expect(m.to.startTime >= '11:00').toBe(true)
    expect(suggestMoves(clash(), { notBefore: `${MON}T10:15` })).toEqual([])
  })

  it('breaks up a day without a pause instead of satisfying the rule at its edge', () => {
    const wall = (hours: number[]) =>
      hours.map(h => ev(`Review ${h}`, `${String(h).padStart(2, '0')}:00`, `${h + 1}:00`))
    const [six] = suggestMoves(wall([9, 10, 11, 12, 13, 14]), { sameDay: true })
    expect(six).toMatchObject({ from: { startTime: '12:00' }, effect: 'clears' })
    // Eight in a row: four and four is the best one move can do. Still long, and it says so.
    const [eight] = suggestMoves(wall([9, 10, 11, 12, 13, 14, 15, 16]), { sameDay: true })
    expect(eight).toMatchObject({
      from: { startTime: '13:00' },
      to: { startTime: '17:00' },
      effect: 'softens',
    })
    expect(eight.remainingFlags.map(f => f.flag.ruleId)).toContain('meeting_saturation')
  })

  it('leaves half an hour to travel between two addresses', () => {
    const week = [
      ev('Client visit', '09:00', '10:00', { location: 'Rua Augusta 10' }),
      ev('Partner review', '10:05', '11:00', { location: 'Av. da Liberdade 200' }),
    ]
    expect(analyzeWeek(week).insight.ruleId).toBe('impossible_transition')
    const moves = suggestMoves(week, { sameDay: true })
    expect(moves.length).toBeGreaterThan(0)
    for (const m of moves) {
      if (m.eventId === 'Partner review') expect(m.to.startTime >= '10:30').toBe(true)
      else expect(m.to.startTime >= '11:30').toBe(true)
    }
  })

  it('answers with nothing when the options cannot be used', () => {
    for (const options of [{ stepMin: 1 }, { max: 0 }, { notBefore: 'tomorrow' }]) {
      expect(suggestMoves(clash(), options)).toEqual([])
    }
    expect(suggestMoves([])).toEqual([])
  })

  it('learns nothing and changes nothing', () => {
    const week = clash()
    const copy = structuredClone(week)
    suggestMoves(week)
    expect(week).toEqual(copy)
    expect(getStorage().getItem('lyra_immovable_meetings')).toBeNull()
  })
})

describe('an alert about the whole week', () => {
  it('is not new, nor cleared, because a slot adds an earlier day', () => {
    const week = ['01', '02', '03'].map(day =>
      ev(`Partner call ${day}`, '19:00', '20:00', { date: `2026-06-${day}` }),
    )
    expect(analyzeWeek(week).flags.map(f => f.ruleId)).toEqual(['bad_week_shape'])
    const impact = whatIf(week, { date: '2026-05-31', startTime: '10:00', endTime: '10:30' })
    expect([...impact.newFlags, ...impact.clearedFlags]).toEqual([])
  })
})

describe('suggestPlan', () => {
  /** Seven hours of meetings: one fewer still leaves a day of them. */
  const full = (more: Partial<CalendarEvent> = {}) => [
    ev('Strategy', '08:00', '10:30', more),
    ev('Product', '11:30', '14:00', {
      attendees: ['me@example.com', 'a@example.com', 'b@example.com'],
      ...more,
    }),
    ev('Planning', '15:00', '17:00', more),
  ]
  const apply = (week: CalendarEvent[], steps: { eventId: string; to: object }[]) =>
    steps.reduce((now, s) => now.map(e => (e.id === s.eventId ? { ...e, ...s.to } : e)), week)

  it('asks for one move when one is enough', () => {
    const plan = suggestPlan(clash())
    const [move] = suggestMoves(clash())
    expect(plan?.effect).toBe('clears')
    expect(plan?.steps).toEqual([
      { eventId: move.eventId, title: move.title, from: move.from, to: move.to, others: move.others },
    ])
  })

  it('finds two that solve what one only softens, with the fewest other people', () => {
    expect(suggestMoves(full())[0].effect).toBe('softens')
    const plan = suggestPlan(full())!
    expect(plan.effect).toBe('clears')
    expect(plan.steps.map(s => s.eventId)).toEqual(['Strategy', 'Planning'])
    expect(plan.clearedFlags.map(c => c.flag.ruleId)).toContain('meeting_saturation')
    expect(analyzeWeek(apply(full(), plan.steps)).insight.isAllClear).toBe(true)
  })

  it('falls back to the move that helps when a second one is not allowed', () => {
    const plan = suggestPlan(full(), { maxMoves: 1 })!
    expect(plan.effect).toBe('softens')
    expect(plan.steps).toHaveLength(1)
  })

  it('never puts one step on top of another', () => {
    const week = [ev('Overseas', '21:00', '21:45'), ev('Vendor', '21:45', '22:30')]
    const [a, b] = suggestPlan(week, { sameDay: true })!.steps
    expect(a.to.date).toBe(b.to.date)
    expect(a.to.startTime >= b.to.endTime || b.to.startTime >= a.to.endTime).toBe(true)
  })

  it('does not move what is not the person’s, or anything into the past', () => {
    expect(suggestPlan(full({ isOrganizer: false }))).toBeNull()
    expect(suggestPlan(full(), { notBefore: `${MON}T18:00` })).toBeNull()
    for (const { to } of suggestPlan(full(), { notBefore: `${MON}T07:00` })!.steps)
      expect(to.date > MON).toBe(true)
  })

  it('is null for a clear week or options it cannot use', () => {
    expect(suggestPlan([])).toBeNull()
    expect(suggestPlan([ev('Sync', '10:00', '11:00')])).toBeNull()
    for (const maxMoves of [0, 4, 1.5, NaN]) expect(suggestPlan(full(), { maxMoves })).toBeNull()
    expect(suggestPlan(full(), { notBefore: 'today' })).toBeNull()
    expect(suggestPlan(full(), { stepMin: 0 })).toBeNull()
  })

  it('does not change the week or teach the engine', () => {
    const week = full()
    const copy = structuredClone(week)
    analyzeWeek(week)
    const stored = JSON.stringify(getStorage())
    suggestPlan(week)
    expect(week).toEqual(copy)
    expect(JSON.stringify(getStorage())).toBe(stored)
  })
})
