import { describe, expect, it } from 'vitest'
import { analyzeWeek, PT_BR_COPY } from './index'
import type { CalendarEvent, Flag, RuleId } from './types'
import { scoreFlag } from './triage'

let n = 0
const ev = (
  date: string,
  startTime: string,
  endTime: string,
  title: string,
  attendees = 0,
): CalendarEvent => ({
  id: `e${++n}`,
  title,
  date,
  startTime,
  endTime,
  location: null,
  attendees: Array.from({ length: attendees }, (_, i) => `p${i}@example.com`),
})
const TUE = '2026-06-02'
const flags = (events: CalendarEvent[], copy?: typeof PT_BR_COPY) => {
  const a = analyzeWeek(events, copy ? { copy } : undefined)
  return [...a.days.flatMap(d => d.flags), ...a.flags]
}
const has = (events: CalendarEvent[], rule: RuleId, title?: string) =>
  flags(events).some(f => f.ruleId === rule && (title === undefined || f.title === title))

describe('back to back only counts when the stretch is long', () => {
  it('two meetings in a row on a light day are not "no room to breathe"', () => {
    expect(
      has(
        [ev(TUE, '10:00', '11:00', 'Planning', 5), ev(TUE, '11:00', '12:00', 'Customer sync', 4)],
        'insufficient_recovery',
      ),
    ).toBe(false)
  })

  it('three hours without a break is', () => {
    const day = [
      ev(TUE, '09:00', '10:00', 'Sync', 4),
      ev(TUE, '10:00', '11:00', 'Review', 4),
      ev(TUE, '11:00', '12:00', 'Planning', 5),
    ]
    expect(has(day, 'insufficient_recovery')).toBe(true)
  })

  it('so are four events in a row, even short ones', () => {
    const day = ['09:00', '09:30', '10:00', '10:30'].map((t, i) => {
      const end = ['09:30', '10:00', '10:30', '11:00'][i]
      return ev(TUE, t, end, `1:1 number ${i + 1}`, 2)
    })
    expect(has(day, 'insufficient_recovery')).toBe(true)
  })
})

describe('weekend work', () => {
  const light = ev('2026-06-02', '10:00', '11:00', 'Team sync', 5)

  it('more than two hours of meetings on the weekend is a week-shape warning', () => {
    const week = [light, ev('2026-06-06', '10:00', '13:00', 'Release review', 6)]
    const flag = flags(week).find(f => f.ruleId === 'bad_week_shape')
    expect(flag?.severity).toBe('warning')
    expect(flag?.detail).toContain('Saturday')
  })

  it('two hours or less is not', () => {
    expect(has([light, ev('2026-06-06', '10:00', '12:00', 'Release review', 6)], 'bad_week_shape')).toBe(
      false,
    )
  })

  it('a long solo block with nothing saying it is work (a match, a hike) is not work', () => {
    expect(has([light, ev('2026-06-06', '09:00', '13:00', 'Football match')], 'bad_week_shape')).toBe(false)
  })

  it('says so in Portuguese', () => {
    const week = [light, ev('2026-06-06', '10:00', '13:00', 'Revisão de release', 6)]
    expect(flags(week, PT_BR_COPY).find(f => f.ruleId === 'bad_week_shape')?.detail).toContain(
      'fim de semana',
    )
  })
})

describe('evenings of work', () => {
  const evening = (date: string, end = '20:00') => ev(date, '19:00', end, 'Asia sync', 5)
  const days = ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04']

  it('three evenings is a pattern', () => {
    const flag = flags(days.slice(0, 3).map(d => evening(d))).find(f => f.ruleId === 'bad_week_shape')
    expect(flag?.severity).toBe('warning')
    expect(flag?.detail).toContain('evening')
  })

  it('one or two evenings are not', () => {
    expect(
      has(
        days.slice(0, 2).map(d => evening(d)),
        'bad_week_shape',
      ),
    ).toBe(false)
  })

  it('work that ends at half past seven is not an evening', () => {
    expect(
      has(
        days.slice(0, 3).map(d => evening(d, '19:30')),
        'bad_week_shape',
      ),
    ).toBe(false)
  })
})

describe('double booking is not a heavy day', () => {
  it('three double-booked days do not make the week look collapsed', () => {
    const week = ['2026-06-01', '2026-06-03', '2026-06-04'].flatMap(d => [
      ev(d, '10:00', '11:00', 'Product sync', 4),
      ev(d, '10:00', '11:00', 'Customer call', 4),
    ])
    const a = analyzeWeek(week)
    expect(a.days.some(d => d.isHeavy)).toBe(false)
    expect(a.flags.some(f => f.ruleId === 'bad_week_shape')).toBe(false)
    expect(a.insight.ruleId).toBe('overcommitment')
  })
})

describe('triage', () => {
  const flag = (ruleId: RuleId, kind?: 'double_booking'): Flag => ({
    ruleId,
    tier: 'usually-true',
    severity: 'critical',
    confidence: 'high',
    title: 't',
    detail: 'd',
    evidence: [],
    eventIds: [],
    ...(kind ? { kind } : {}),
  })

  it('a critical double booking outranks the week shape; plain overcommitment does not', () => {
    expect(scoreFlag(flag('overcommitment', 'double_booking'))).toBeGreaterThan(
      scoreFlag(flag('bad_week_shape')),
    )
    expect(scoreFlag(flag('overcommitment'))).toBeLessThan(scoreFlag(flag('bad_week_shape')))
  })

  it('but not the rules that rank above the week shape', () => {
    expect(scoreFlag(flag('overcommitment', 'double_booking'))).toBeLessThan(
      scoreFlag(flag('impossible_transition')),
    )
  })
})
