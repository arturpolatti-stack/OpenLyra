// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { memo } from './memo'
import { analyzeWeek } from './rulesEngine'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent, Severity } from './types'

/** What counts as evidence of work, and what a person would rather not be told. */

const ev = (
  title: string,
  startTime: string,
  endTime: string,
  people = 1,
  date = '2026-06-02',
): CalendarEvent => ({
  id: `${date} ${title}`,
  title,
  date,
  startTime,
  endTime,
  location: null,
  attendees: Array.from({ length: people }, (_, i) => `p${i}@example.com`),
})

const alert = (events: CalendarEvent[], ruleId: string): Severity | null => {
  const week = analyzeWeek(events)
  return [...week.days.flatMap(d => d.flags), ...week.flags].find(f => f.ruleId === ruleId)?.severity ?? null
}

beforeEach(() => setStorage(createMemoryStorage()))

describe('late evenings', () => {
  it.each([
    ['Dinner with friends', 4, null],
    ['Ceramics', 1, null],
    ['Client dinner', 1, 'critical'],
    ['Jantar com cliente', 2, 'critical'],
    ['Overseas', 2, 'critical'],
  ])('%s', (title, people, expected) => {
    expect(alert([ev(title, '20:00', '22:00', people)], 'late_day_spill')).toBe(expected)
  })

  it('counts something unknown after a full day of work', () => {
    const day = [ev('Customer interviews', '09:00', '12:00', 3), ev('Planning meeting', '13:00', '16:00', 4)]
    expect(alert([...day, ev('Release notes', '20:00', '21:30')], 'late_day_spill')).toBe('critical')
  })

  it('says nothing about four evenings of a hobby, and does about three of work', () => {
    const nights = (title: string, people: number) =>
      ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04'].map(d =>
        ev(title, '19:00', '20:30', people, d),
      )
    expect(alert(nights('Ceramics', 1), 'bad_week_shape')).toBeNull()
    expect(alert(nights('Asia sync', 5), 'bad_week_shape')).not.toBeNull()
  })
})

describe('meetings that hide', () => {
  it('reads a catch-up with a colleague in working hours as a meeting', () => {
    const at = (start: string, end: string, date?: string) =>
      alert(
        [ev('Catch-up with Bia', start, end, 2, date), ev('Vendor call', start, end, 3, date)],
        'overcommitment',
      )
    expect(at('10:00', '11:00')).not.toBeNull()
    // Saturday: it is a friend.
    expect(at('10:00', '11:00', '2026-06-06')).toBeNull()
  })

  it('does not count lunch with the team as a meeting', () => {
    const day = [
      ev('Planning circle', '09:00', '11:00', 4),
      ev('Lunch with the team', '12:00', '14:00', 6),
      ev('Data session', '15:00', '17:00', 4),
    ]
    expect(alert(day, 'meeting_saturation')).toBe(
      alert(
        day.filter(e => !e.title.startsWith('Lunch')),
        'meeting_saturation',
      ),
    )
  })
})

describe('a long run without a pause', () => {
  const run = (...times: [string, string][]) =>
    times.map(([a, b], i) => ev(`Project meeting ${i + 1}`, a, b, 4))

  it('is told even when the day has a real pause later', () => {
    const day = run(['09:00', '10:15'], ['10:30', '11:45'], ['12:00', '13:15'], ['15:00', '16:00'])
    expect(alert(day, 'insufficient_recovery')).toBe('warning')
    expect(analyzeWeek(day).insight.body).not.toMatch(/undefined|NaN/)
  })

  it('ends at a real pause', () => {
    expect(
      alert(run(['09:00', '10:30'], ['11:15', '12:30'], ['14:00', '15:00']), 'insufficient_recovery'),
    ).toBeNull()
  })

  it('leaves a light morning alone', () => {
    expect(
      alert(run(['09:00', '09:30'], ['09:40', '10:10'], ['10:20', '10:50']), 'insufficient_recovery'),
    ).toBeNull()
  })
})

describe('memo', () => {
  it('asks once, keeps undefined, and never grows past its limit', () => {
    let asked = 0
    const f = memo(text => (asked++, text === 'x' ? undefined : text), 2)
    f('x')
    f('x')
    expect(asked).toBe(1)
    f('a')
    f('b')
    expect(f('b')).toBe('b')
    f('x')
    expect(asked).toBe(4)
  })
})
