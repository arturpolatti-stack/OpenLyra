import { beforeEach, describe, expect, it } from 'vitest'
import { CHANGE_MEMORY_DAYS, getChangeAnswers, recordChangeAnswer, resetChangeAnswers } from './changeMemory'
import { decide, type Change } from './decide'
import { analyzeWeek } from './rulesEngine'
import { createMemoryStorage, getStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'
const NOW = Date.parse('2026-06-01T09:00:00Z')
const DAY = 86_400_000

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
  isOrganizer: true,
  selfResponseStatus: 'accepted',
  ...extra,
})

const clash = (extra: Partial<CalendarEvent> = {}) => [
  event('Portfolio talk', '10:00', '11:00', extra),
  event('Finance call', '10:00', '11:00', { isOrganizer: false }),
]
const wall = () => [
  event('One', '09:00', '10:30'),
  event('Two', '11:00', '12:30', { isOrganizer: false }),
  event('Three', '14:00', '15:30', { isOrganizer: false }),
  event('Four', '16:00', '17:30', { isOrganizer: false }),
]

beforeEach(() => setStorage(createMemoryStorage()))

describe('decide', () => {
  it('has nothing to say about a clear week, a missing alert or options it cannot use', () => {
    expect(decide([event('Sync', '10:00', '11:00')])).toBeNull()
    expect(decide(clash(), { about: { ruleId: 'late_day_spill', date: TUE } })).toBeNull()
    expect(decide(clash(), { stepMin: 1 })).toBeNull()
    expect(decide(clash(), { notBefore: 'soon' })).toBeNull()
    expect(decide(clash(), { maxChanges: 3 })).toBeNull()
  })

  it('declines an optional invite rather than moving anybody', () => {
    const { best } = decide(clash({ isOrganizer: false, isOptional: true }))!
    expect(best).toMatchObject({
      effect: 'clears',
      reasons: ['optional'],
      measure: { name: 'overlap_minutes', before: 60, after: 0 },
    })
    expect(best!.changes).toEqual([
      {
        kind: 'decline',
        eventId: 'Portfolio talk',
        title: 'Portfolio talk',
        from: { date: TUE, startTime: '10:00', endTime: '11:00' },
        others: 2,
      },
    ])
  })

  it('only proposes what the host can carry out', () => {
    const week = clash({ isOrganizer: false, isOptional: true })
    expect(decide(week, { kinds: ['move', 'shorten'] })).toMatchObject({
      best: null,
      held: [{ why: 'theirs' }, { why: 'theirs' }],
    })
    expect(decide(week, { kinds: ['ask'] })!.best!.changes[0].kind).toBe('ask')
  })

  it('puts what the person can do before what somebody else has to agree to', () => {
    const { best, alternatives } = decide(wall(), { maxAlternatives: 5 })!
    // Six hours of meetings: moving their own only helps, asking would not be theirs to decide.
    expect(best).toMatchObject({
      effect: 'eases',
      changes: [{ kind: 'move', title: 'One' }],
      measure: { name: 'meeting_minutes', before: 360, after: 270 },
    })
    const kinds = alternatives.map(o => o.changes[0].kind)
    expect(kinds).toEqual([...kinds].sort((a, b) => Number(a === 'ask') - Number(b === 'ask')))
  })

  it('leaves what has started and says why', () => {
    const { best, held } = decide(clash(), { notBefore: `${TUE}T10:30`, kinds: ['move'] })!
    expect(best).toBeNull()
    expect(held.map(h => h.why)).toEqual(['started', 'started'])
  })

  it('does not call people to a meeting two hours from now when tomorrow would do', () => {
    // Wednesday’s full day, read on Monday morning.
    const day = wall().map(e => ({ ...e, date: '2026-06-03' }))
    const first = (extra: Partial<CalendarEvent>) =>
      decide(
        day.map(e => (e.title === 'One' ? { ...e, ...extra } : e)),
        { notBefore: '2026-06-01T07:30' },
      )!.best!.changes[0].to!.date
    expect(first({})).toBe('2026-06-02')
  })

  it('looks after a day that is not the headline', () => {
    const late = [event('Release call', '20:30', '22:00', { date: '2026-06-04' })]
    const week = [...wall(), event('Five', '18:00', '19:00'), ...late]
    expect(analyzeWeek(week).insight.affectedDate).toBe(TUE)
    expect(decide(week, { about: { ruleId: 'late_day_spill', date: '2026-06-04' } })!.best).toMatchObject({
      effect: 'clears',
      changes: [{ title: 'Release call' }],
    })
  })

  it('does not propose a slightly shorter meeting to get under a limit', () => {
    const week = [event('One', '09:00', '11:00'), event('Two', '13:00', '15:15', { isOrganizer: false })]
    expect(analyzeWeek(week).insight.ruleId).toBe('meeting_saturation')
    const { best, alternatives } = decide(week)!
    expect([best!, ...alternatives].flatMap(o => o.changes).some(c => c.kind === 'shorten')).toBe(false)
  })

  it('does not land on a day that is already full', () => {
    const full = ['09:00', '11:30', '14:00'].map((t, i) =>
      event(`Wednesday ${i}`, t, `${Number(t.slice(0, 2)) + 1}:30`, {
        date: '2026-06-03',
        isOrganizer: false,
      }),
    )
    const { best } = decide([...wall(), ...full])!
    expect(best!.changes[0].to!.date).not.toBe('2026-06-03')
  })
})

describe('what the person answers', () => {
  const first = (now = NOW) => decide(clash(), { now, kinds: ['move'] })!.best!
  const isSame = (a: Change, b: Change) => a.to?.date === b.to?.date && a.to?.startTime === b.to?.startTime

  it('is not offered again: another time, then that event is left alone', () => {
    const one = first()
    recordChangeAnswer(one.changes, 'refused', NOW)
    const two = first()
    expect(isSame(one.changes[0], two.changes[0])).toBe(false)
    recordChangeAnswer(two.changes, 'undone', NOW)
    const { best, held } = decide(clash(), { now: NOW, kinds: ['move'] })!
    expect(best).toBeNull()
    expect(held.map(h => h.why)).toEqual(['refused', 'theirs'])
  })

  it('never hides the alert, and fades', () => {
    recordChangeAnswer(first().changes, 'refused', NOW)
    recordChangeAnswer(first().changes, 'refused', NOW)
    expect(analyzeWeek(clash()).insight.ruleId).toBe('overcommitment')
    expect(first(NOW + (CHANGE_MEMORY_DAYS + 1) * DAY)).not.toBeNull()
  })

  it('learns that other days are fine, or are not', () => {
    const otherDay: Change = {
      kind: 'move',
      eventId: 'x',
      title: 'Other',
      from: { date: '2026-05-26', startTime: '10:00', endTime: '11:00' },
      to: { date: '2026-05-27', startTime: '10:00', endTime: '11:00' },
      others: 1,
    }
    const before = first()
    expect(before.changes[0].to!.date).toBe(TUE)
    for (let i = 0; i < 6; i++) {
      recordChangeAnswer([{ ...otherDay, eventId: `x${i}` }], 'made', NOW)
      recordChangeAnswer(
        [
          {
            ...otherDay,
            eventId: `y${i}`,
            title: 'Else',
            to: { ...otherDay.to!, date: otherDay.from.date, startTime: '13:00' },
          },
        ],
        'refused',
        NOW,
      )
    }
    const after = first()
    expect(after.changes[0].to!.date).not.toBe(TUE)
    expect(after.reasons).toContain('like_before')
  })

  it('is kept in plain sight, and can be forgotten', () => {
    recordChangeAnswer(first().changes, 'made', NOW)
    expect(getChangeAnswers()).toMatchObject([{ answer: 'made', kind: 'move', title: 'portfolio talk' }])
    resetChangeAnswers()
    expect(getChangeAnswers()).toEqual([])
  })

  it('survives broken storage', () => {
    getStorage().setItem('lyra_change_answers', '[{"ts":1,"answer":"made"},7,null]')
    expect(getChangeAnswers()).toEqual([])
    getStorage().setItem('lyra_change_answers', '{')
    expect(first().effect).toBe('clears')
  })
})
