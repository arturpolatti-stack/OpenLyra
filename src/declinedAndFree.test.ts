// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { analyzeWeek } from './rulesEngine'
import { classQuestions } from './classQuestions'
import { sanitizeEvents } from './sanitizeEvents'
import { compareSlots, whatIf } from './whatIf'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'
const team = ['me@example.com', 'a@example.com', 'b@example.com']
const ev = (
  id: string,
  title: string,
  s: string,
  e: string,
  x: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title,
  date: TUE,
  startTime: s,
  endTime: e,
  location: null,
  attendees: team,
  ...x,
})
const at = (startTime: string, endTime: string) => ({ date: TUE, startTime, endTime })

describe('an event the person declined is not on their calendar', () => {
  it('is dropped on the way in; accepted, tentative, pending and unanswered events stay', () => {
    const kept = sanitizeEvents([
      ev('d', 'Declined', '09:00', '10:00', { selfResponseStatus: 'declined' }),
      ev('a', 'Accepted', '10:00', '11:00', { selfResponseStatus: 'accepted' }),
      ev('t', 'Tentative', '11:00', '12:00', { selfResponseStatus: 'tentative' }),
      ev('p', 'Pending', '13:00', '14:00', { selfResponseStatus: 'needsAction', isPending: true }),
      ev('n', 'No answer field', '14:00', '15:00'),
    ])
    expect(kept.map(e => e.id)).toEqual(['a', 't', 'p', 'n'])
  })

  it('a declined all-day-long meeting takes no free time and is no overlap in the what-if', () => {
    const offsite = ev('o', 'Offsite', '09:00', '17:00')
    const accepted = whatIf([{ ...offsite, selfResponseStatus: 'accepted' }], at('10:00', '10:30'))
    expect(accepted.conflicts.map(c => c.title)).toEqual(['Offsite'])

    const declined = whatIf([{ ...offsite, selfResponseStatus: 'declined' }], at('10:00', '10:30'))
    expect(declined.conflicts).toEqual([])
    expect(declined.rules.find(r => r.rule === 'focus')).toMatchObject({ before: 540, after: 450 })
    expect(declined.rules.find(r => r.rule === 'run')).toMatchObject({ before: 0, after: 30 })
    expect(declined.verdict).toBe('clean')
  })

  it('a time that only overlaps a declined meeting is as good as an empty slot', () => {
    const week = [ev('s', 'Standup', '10:00', '10:30', { selfResponseStatus: 'declined' })]
    const { best } = compareSlots(week, [at('10:00', '10:30')])
    expect(best?.verdict).toBe('clean')
  })

  it('does not count as load in the week analysis', () => {
    // Four back-to-back meetings that the person declined must not make the day look overloaded.
    const heavy = (status?: CalendarEvent['selfResponseStatus']) =>
      ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'].map((s, i) =>
        ev(`m${i}`, 'Review', s, `${String(Number(s.slice(0, 2)) + 1).padStart(2, '0')}:00`, {
          selfResponseStatus: status,
        }),
      )
    const declined = analyzeWeek(heavy('declined'))
    expect(declined.insight.isAllClear).toBe(true)
    expect(analyzeWeek(heavy('accepted')).insight.isAllClear).toBeFalsy()
  })

  it('is not something Lyra asks about', () => {
    const e = ev('x', 'Zorbing', '15:00', '15:45', {
      attendees: ['me@example.com'],
      selfResponseStatus: 'declined',
    })
    expect(classQuestions([e])).toEqual([])
    expect(classQuestions([{ ...e, selfResponseStatus: 'accepted' }])).toHaveLength(1)
  })
})

describe('a free block is not an overlap', () => {
  it('overlapping "Free" or "Bloqueio" is not a conflict, the same as it takes no free time', () => {
    for (const title of ['Free', 'Bloqueio']) {
      const impact = whatIf(
        [ev('f', title, '10:00', '11:00', { attendees: ['me@example.com'] })],
        at('10:00', '10:30'),
      )
      expect(impact.conflicts).toEqual([])
      expect(impact.verdict).toBe('clean')
    }
  })

  it('a real event next to it still overlaps', () => {
    const week = [
      ev('f', 'Free', '10:00', '11:00', { attendees: ['me@example.com'] }),
      ev('m', 'Design review', '10:00', '10:30'),
    ]
    expect(whatIf(week, at('10:00', '10:30')).conflicts.map(c => c.title)).toEqual(['Design review'])
  })
})
