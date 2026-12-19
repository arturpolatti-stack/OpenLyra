// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareSlots, focusWindow, whatIf } from './whatIf'
import { analyzeWeek } from './rulesEngine'
import { confirmImmovable } from './meetingImmovability'
import { getStorage } from './storage'
import type { CalendarEvent } from './types'

const WED = '2026-06-03'
const FRI = '2026-06-05'

const ev = (id: string, title: string, date: string, s: string, e: string, people = 1): CalendarEvent => ({
  id,
  title,
  date,
  startTime: s,
  endTime: e,
  location: null,
  attendees: Array.from({ length: people }, (_, i) => `p${i}@example.com`),
})

/** Wednesday has exactly one free stretch of two hours (10:00-12:00); Friday is empty. */
const week = (): CalendarEvent[] => [
  ev('sync', 'Team sync', WED, '09:00', '10:00', 3),
  ev('lunch', 'Lunch', WED, '12:00', '13:00'),
  ev('ws', 'Planning session', WED, '14:30', '18:00', 3),
]

describe('whatIf: the three rules', () => {
  it('says a slot that splits the only two-hour block breaks the focus rule, with the numbers', () => {
    const r = whatIf(week(), { date: WED, startTime: '11:00', endTime: '11:30' })
    const focus = r.rules.find(x => x.rule === 'focus')!
    expect(focus.caused).toBe(true)
    expect(focus.before).toBe(120)
    expect(focus.after).toBe(90) // 13:00-14:30 is what is left
    expect(r.focusStretches).toEqual({ before: 1, after: 0 })
    expect(r.cost.lostFocusMin).toBe(30)
    expect(r.verdict).toBe('costly')
  })

  it('is clean on an empty day', () => {
    const r = whatIf(week(), { date: FRI, startTime: '10:00', endTime: '11:00' })
    expect(r.verdict).toBe('clean')
    expect(r.cost.rulesBroken).toBe(0)
    expect(r.conflicts).toEqual([])
  })

  it('does not blame the slot for a rule that was already broken', () => {
    const crowded = [ev('a', 'Planning', WED, '09:30', '17:00', 3)]
    // 09:00-09:30 and 17:00-18:00 were already under two hours.
    const elsewhere = whatIf(crowded, { date: WED, startTime: '09:00', endTime: '09:30' })
    expect(elsewhere.rules.find(x => x.rule === 'focus')!.caused).toBe(false)
    // Trimming the longest of them makes a failing rule worse, and that is counted.
    const trims = whatIf(crowded, { date: WED, startTime: '17:00', endTime: '17:30' })
    expect(trims.rules.find(x => x.rule === 'focus')!.caused).toBe(true)
  })

  it('flags a meeting inside a no-meeting window, and only when it is new', () => {
    const r = whatIf(week(), { date: WED, startTime: '12:15', endTime: '12:45' })
    const w = r.rules.find(x => x.rule === 'window')!
    expect(w.caused).toBe(true)
    expect(w.detail).toEqual(['12:00-13:00'])
    expect(
      whatIf(week(), { date: WED, startTime: '10:00', endTime: '10:30' }).rules.find(
        x => x.rule === 'window',
      )!.caused,
    ).toBe(false)
  })

  it('flags a run of back-to-back meetings that goes past the limit', () => {
    const wk = [
      ev('m1', 'Sync one', FRI, '09:00', '10:30', 3),
      ev('m2', 'Sync two', FRI, '10:30', '11:30', 3),
    ]
    const r = whatIf(
      wk,
      { date: FRI, startTime: '11:30', endTime: '12:00' },
      { rules: { maxMeetingRunMin: 180 } },
    )
    const run = r.rules.find(x => x.rule === 'run')!
    expect(run.before).toBe(150)
    expect(run.after).toBe(180)
    expect(run.caused).toBe(false)
    const longer = whatIf(
      wk,
      { date: FRI, startTime: '11:30', endTime: '12:30' },
      { rules: { maxMeetingRunMin: 180 } },
    )
    expect(longer.rules.find(x => x.rule === 'run')!.caused).toBe(true)
  })

  it('takes the person’s own rules', () => {
    const slot = { date: WED, startTime: '11:00', endTime: '11:30' }
    expect(
      whatIf(week(), slot, { rules: { minFocusMin: 30 } }).rules.find(x => x.rule === 'focus')!.caused,
    ).toBe(false)
  })
})

describe('whatIf: conflicts and alerts', () => {
  it('lists the events a slot overlaps and whether they can move', () => {
    const r = whatIf(week(), { date: WED, startTime: '15:00', endTime: '15:30' })
    expect(r.conflicts).toEqual([
      { id: 'ws', title: 'Planning session', startTime: '14:30', endTime: '18:00', movable: true },
    ])
    expect(r.verdict).toBe('costly')
  })

  it('is blocked when the overlapped event is one the person made immovable', () => {
    confirmImmovable('Planning session', WED)
    const r = whatIf(week(), { date: WED, startTime: '15:00', endTime: '15:30' })
    expect(r.conflicts[0].movable).toBe(false)
    expect(r.verdict).toBe('blocked')
  })

  it('reports an alert the slot creates, and one it would not', () => {
    const heavy = [
      ev('a', 'Review', WED, '09:00', '11:00', 3),
      ev('b', 'Strategy', WED, '11:00', '13:00', 3),
      ev('c', 'Roadmap', WED, '14:00', '17:00', 3),
    ]
    const r = whatIf(heavy, { date: WED, startTime: '17:00', endTime: '19:00' })
    expect(r.newFlags.length).toBeGreaterThan(0)
    expect(r.newFlags.every(f => f.date === WED)).toBe(true)
    expect(whatIf(heavy, { date: FRI, startTime: '10:00', endTime: '11:00' }).newFlags).toEqual([])
  })

  it('rejects a slot that is not a forward range on one day', () => {
    expect(() => whatIf(week(), { date: WED, startTime: '11:00', endTime: '10:00' })).toThrow(RangeError)
    expect(() => whatIf(week(), { date: 'x', startTime: '10:00', endTime: '11:00' })).toThrow(RangeError)
    expect(() => whatIf(week(), { date: WED, startTime: '10:00', endTime: '10:00' })).toThrow(RangeError)
  })
})

describe('compareSlots', () => {
  const slots = [
    { date: WED, startTime: '11:00', endTime: '11:30' },
    { date: FRI, startTime: '10:00', endTime: '10:30' },
    { date: WED, startTime: '12:15', endTime: '12:45' },
  ]

  it('puts the clean slot first and names it best', () => {
    const { ranked, best } = compareSlots(week(), slots)
    expect(ranked).toHaveLength(3)
    expect(ranked[0].slot).toEqual(slots[1])
    expect(best?.slot).toEqual(slots[1])
  })

  it('has no best when every slot costs something: sometimes the answer is to suggest nothing', () => {
    const { ranked, best } = compareSlots(week(), [slots[0], slots[2]])
    expect(best).toBeNull()
    expect(ranked).toHaveLength(2)
  })

  it('keeps the order given when slots cost the same', () => {
    const a = { date: FRI, startTime: '09:00', endTime: '09:30' }
    const b = { date: FRI, startTime: '17:30', endTime: '18:00' }
    expect(compareSlots(week(), [b, a]).ranked.map(i => i.slot)).toEqual([b, a])
  })
})

describe('whatIf is read-only', () => {
  it('writes nothing to the learning store and does not change its input', () => {
    const wk = week()
    const before = JSON.stringify(wk)
    const store = getStorage()
    const snapshot = JSON.stringify(Object.fromEntries(Object.keys(store).map(k => [k, (store as never)[k]])))
    compareSlots(wk, [{ date: WED, startTime: '11:00', endTime: '11:30' }])
    expect(JSON.stringify(wk)).toBe(before)
    expect(JSON.stringify(Object.fromEntries(Object.keys(store).map(k => [k, (store as never)[k]])))).toBe(
      snapshot,
    )
  })

  it('leaves the real analysis of the week exactly as it was', () => {
    const wk = week()
    const a = JSON.stringify(analyzeWeek(wk))
    whatIf(wk, { date: WED, startTime: '11:00', endTime: '11:30' })
    expect(JSON.stringify(analyzeWeek(wk))).toBe(a)
  })
})

describe('focusWindow: is the continuous window still there?', () => {
  it('keeps a day whose longest stretch meets the wanted minutes', () => {
    const out = focusWindow(week(), WED, { rules: { minFocusMin: 120 } })
    expect(out).toMatchObject({ longestMin: 120, wantedMin: 120, applies: true, kept: true })
  })

  it('loses the window when a meeting lands inside it', () => {
    const split = [...week(), ev('x', 'Review', WED, '11:00', '11:30', 3)]
    const out = focusWindow(split, WED, { rules: { minFocusMin: 120 } })
    expect(out.kept).toBe(false)
    expect(out.longestMin).toBeLessThan(120)
  })

  it('does not judge a weekday the rule does not cover', () => {
    const wedIsDay3 = focusWindow(week(), WED, { rules: { minFocusMin: 120, focusDays: [2, 4] } })
    expect(wedIsDay3).toMatchObject({ applies: false, kept: false })
  })

  it('does not count a pending invite as busy', () => {
    const pending: CalendarEvent = {
      ...ev('p', 'Invite', WED, '10:00', '12:00', 3),
      selfResponseStatus: 'needsAction',
    }
    const out = focusWindow([...week(), pending], WED, { rules: { minFocusMin: 120 } })
    expect(out.kept).toBe(true)
  })
})
