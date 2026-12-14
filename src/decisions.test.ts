// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  correctDecision,
  dismissRevisit,
  EXCEPTIONS_BEFORE_ASKING,
  exceptionFor,
  forgetDecision,
  getDecisions,
  recordDecision,
  resetDecisions,
  rulesToRevisit,
} from './decisions'
import { whatIf } from './whatIf'
import { getStorage } from './storage'
import type { CalendarEvent } from './types'

const WED = '2026-06-03'
const FRI = '2026-06-05'
const DAY = 86_400_000
const T0 = Date.parse('2026-06-01T12:00:00Z')

const ev = (id: string, title: string, date: string, s: string, e: string, people = 1): CalendarEvent => ({
  id,
  title,
  date,
  startTime: s,
  endTime: e,
  location: null,
  attendees: Array.from({ length: people }, (_, i) => `p${i}@example.com`),
})
const week = (): CalendarEvent[] => [
  ev('sync', 'Oncology follow-up', WED, '09:00', '10:00', 3),
  ev('lunch', 'Lunch', WED, '12:00', '13:00'),
  ev('ws', 'Planning session', WED, '14:30', '17:00', 3),
]
const costly = (start = '11:00', end = '11:30') =>
  whatIf(week(), { date: WED, startTime: start, endTime: end })
/** Distinct slots that all split Wednesday's only two-hour stretch (10:00-12:00). */
const costlyN = (i: number) => {
  const m = (n: number) => String(n).padStart(2, '0')
  return costly(`10:${m(i * 10)}`, `10:${m(i * 10 + 5)}`)
}
const clean = () => whatIf(week(), { date: FRI, startTime: '10:00', endTime: '10:30' })

describe('recording a decision', () => {
  it('keeps the slot, what Lyra said and the rules it would have broken, and nothing else', () => {
    const d = recordDecision(costly(), 'declined', T0)
    expect(d).toMatchObject({
      slot: { date: WED, startTime: '11:00', endTime: '11:30' },
      said: 'costly',
      broke: ['focus'],
      choice: 'declined',
      corrections: [],
    })
    const stored = getStorage().getItem('lyra_decisions')!
    for (const secret of ['Oncology', 'Planning', 'Lunch', 'example.com'])
      expect(stored).not.toContain(secret)
  })

  it('lists newest first and survives a corrupted store', () => {
    recordDecision(costly(), 'declined', T0)
    recordDecision(clean(), 'accepted', T0 + 1)
    expect(getDecisions().map(d => d.choice)).toEqual(['accepted', 'declined'])
    getStorage().setItem('lyra_decisions', '{not json')
    expect(getDecisions()).toEqual([])
    getStorage().setItem('lyra_decisions', JSON.stringify([{ id: 1 }, null, 'x']))
    expect(getDecisions()).toEqual([])
  })

  it('refuses an exception to a slot that was clean', () => {
    expect(() => recordDecision(clean(), 'exception', T0)).toThrow(RangeError)
    expect(getDecisions()).toEqual([])
  })

  it('gives distinct ids even when two answers share a millisecond', () => {
    const a = recordDecision(costly(), 'declined', T0)
    const b = recordDecision(costly(), 'declined', T0)
    expect(a.id).not.toBe(b.id)
  })
})

describe('an exception is for that slot only', () => {
  it('matches the same date and times, not a neighbouring slot', () => {
    recordDecision(costly(), 'exception', T0)
    expect(exceptionFor({ date: WED, startTime: '11:00', endTime: '11:30' })).not.toBeNull()
    expect(exceptionFor({ date: WED, startTime: '11:00', endTime: '12:00' })).toBeNull()
    expect(exceptionFor({ date: WED, startTime: '11:15', endTime: '11:45' })).toBeNull()
    expect(exceptionFor({ date: FRI, startTime: '11:00', endTime: '11:30' })).toBeNull()
  })

  it('ends with its day when the host passes today', () => {
    recordDecision(costly(), 'exception', T0)
    const slot = { date: WED, startTime: '11:00', endTime: '11:30' }
    expect(exceptionFor(slot, WED)).not.toBeNull()
    expect(exceptionFor(slot, '2026-06-04')).toBeNull()
  })

  it('does not count a declined or accepted answer as an exception', () => {
    recordDecision(costly(), 'declined', T0)
    expect(exceptionFor({ date: WED, startTime: '11:00', endTime: '11:30' })).toBeNull()
  })
})

describe('correcting the history', () => {
  it('changes the choice and keeps what it was changed from', () => {
    const d = recordDecision(costly(), 'exception', T0)
    const fixed = correctDecision(d.id, 'declined', T0 + 5)!
    expect(fixed.choice).toBe('declined')
    expect(fixed.corrections).toEqual([{ ts: T0 + 5, from: 'exception', to: 'declined' }])
    expect(exceptionFor(d.slot)).toBeNull()
  })

  it('can turn a declined slot into an exception, but not a clean slot', () => {
    const a = recordDecision(costly(), 'declined', T0)
    expect(correctDecision(a.id, 'exception', T0 + 1)?.choice).toBe('exception')
    const b = recordDecision(clean(), 'accepted', T0)
    expect(correctDecision(b.id, 'exception', T0 + 1)).toBeNull()
    expect(getDecisions().find(d => d.id === b.id)!.choice).toBe('accepted')
  })

  it('returns null for an unknown entry and leaves the same choice alone', () => {
    expect(correctDecision('nope', 'declined')).toBeNull()
    const d = recordDecision(costly(), 'declined', T0)
    expect(correctDecision(d.id, 'declined', T0 + 1)?.corrections).toEqual([])
  })

  it('forgets one entry, or all of them', () => {
    const a = recordDecision(costly(), 'declined', T0)
    recordDecision(clean(), 'accepted', T0 + 1)
    expect(forgetDecision(a.id)).toBe(true)
    expect(forgetDecision(a.id)).toBe(false)
    expect(getDecisions()).toHaveLength(1)
    resetDecisions()
    expect(getDecisions()).toEqual([])
  })
})

describe('rules to revisit', () => {
  const makeExceptions = (n: number, start = T0) => {
    for (let i = 0; i < n; i++) recordDecision(costlyN(i), 'exception', start + i)
  }

  it('names a rule after three exceptions to it, and not before', () => {
    makeExceptions(EXCEPTIONS_BEFORE_ASKING - 1)
    expect(rulesToRevisit(T0 + DAY)).toEqual([])
    makeExceptions(1, T0 + 10)
    expect(rulesToRevisit(T0 + DAY)).toEqual([{ rule: 'focus', count: 3 }])
  })

  it('does not count declined answers, corrected-away exceptions or exceptions older than 90 days', () => {
    for (let i = 0; i < 3; i++) recordDecision(costly(), 'declined', T0 + i)
    expect(rulesToRevisit(T0 + DAY)).toEqual([])
    makeExceptions(3)
    const first = getDecisions().find(d => d.choice === 'exception')!
    correctDecision(first.id, 'declined', T0 + 99)
    expect(rulesToRevisit(T0 + DAY)).toEqual([])
    resetDecisions()
    makeExceptions(3)
    expect(rulesToRevisit(T0 + 91 * DAY)).toEqual([])
  })

  it('stops asking once the person has answered, and asks again after three more', () => {
    makeExceptions(3)
    dismissRevisit('focus', T0 + 100)
    expect(rulesToRevisit(T0 + DAY)).toEqual([])
    for (let i = 0; i < 3; i++) recordDecision(costlyN(i + 3), 'exception', T0 + 200 + i)
    expect(rulesToRevisit(T0 + DAY)).toEqual([{ rule: 'focus', count: 3 }])
  })

  it('never changes a rule: it only reports', () => {
    makeExceptions(5)
    const before = costly().rules.find(r => r.rule === 'focus')!.limit
    rulesToRevisit(T0 + DAY)
    expect(costly().rules.find(r => r.rule === 'focus')!.limit).toBe(before)
  })
})
