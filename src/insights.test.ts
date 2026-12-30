import { describe, expect, it } from 'vitest'
import { analyzeWeek, flagHeadline, PT_BR_COPY, type CalendarEvent } from './index'

const at = (id: string, startTime: string, endTime: string): CalendarEvent => ({
  id,
  title: id,
  date: '2027-01-05',
  startTime,
  endTime,
  location: null,
  attendees: ['a@co.com', 'b@co.com'],
})

describe('the headline of an alert', () => {
  it('says that two things are at the same time, not that the day is too full', () => {
    const { insight } = analyzeWeek([at('Budget', '10:00', '11:00'), at('Hiring', '10:30', '11:30')])
    expect(insight.headline).toBe('Tuesday has two things at the same time.')
    expect(insight.fix).toBe('Move one of them, or say you can’t be there.')
  })

  it('has a line for every kind, in both languages', () => {
    expect(flagHeadline({ ruleId: 'overcommitment' }, 'Tuesday')).toBe('Tuesday is carrying too much.')
    expect(flagHeadline({ ruleId: 'overcommitment', kind: 'double_booking' }, 'Terça', PT_BR_COPY)).toBe(
      'Terça tem duas coisas no mesmo horário.',
    )
  })
})
