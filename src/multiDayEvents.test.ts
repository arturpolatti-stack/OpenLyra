// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { whatIf } from './whatIf'
import { analyzeWeek } from './rulesEngine'
import type { CalendarEvent } from './types'

const offsite: CalendarEvent = {
  id: 'o',
  title: 'Offsite workshop',
  date: '2026-06-02',
  startTime: '09:00',
  endDate: '2026-06-04',
  endTime: '17:00',
  isAllDay: false,
  location: null,
  attendees: ['me@example.com', 'team@example.com'],
}
const at = (date: string, startTime: string, endTime: string) => ({ date, startTime, endTime })

describe('an offsite of several days', () => {
  it('overlaps a slot in its working hours on every day', () => {
    for (const d of ['2026-06-02', '2026-06-03', '2026-06-04']) {
      expect(whatIf([offsite], at(d, '10:00', '10:30')).conflicts.map(c => c.title)).toEqual([
        'Offsite workshop',
      ])
    }
  })

  it('does not overlap an evening slot in the middle: the night is not busy', () => {
    expect(whatIf([offsite], at('2026-06-03', '19:00', '19:30')).conflicts).toEqual([])
  })

  it('counts a working day per day, not 24 hours', () => {
    const r = analyzeWeek([offsite])
    expect(r.days.map(d => d.totalWorkMinutes)).toEqual([540, 540, 480])
  })
})
