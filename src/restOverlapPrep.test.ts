import { describe, expect, it } from 'vitest'
import { analyzeWeek, PT_BR_COPY } from './index'
import type { CalendarEvent, RuleId } from './types'
import { overlapMinutes } from './time'

const DAY = '2026-06-02'
let n = 0
const ev = (startTime: string, endTime: string, title: string, attendees = 0): CalendarEvent => ({
  id: `e${++n}`,
  title,
  date: DAY,
  startTime,
  endTime,
  location: null,
  attendees: Array.from({ length: attendees }, (_, i) => `p${i}@example.com`),
})
const flagsOf = (events: CalendarEvent[], copy?: typeof PT_BR_COPY) => {
  const a = analyzeWeek(events, copy ? { copy } : undefined)
  const day = a.days.find(d => d.date === DAY)
  return day?.flags ?? []
}
const has = (events: CalendarEvent[], rule: RuleId) => flagsOf(events).some(f => f.ruleId === rule)

describe('rest is not load', () => {
  it('a lunch next to a meeting is not a missing gap', () => {
    expect(
      has([ev('11:00', '12:00', 'Design sync', 4), ev('12:30', '13:30', 'Lunch')], 'insufficient_recovery'),
    ).toBe(false)
  })

  it('the time a lunch takes counts as gap between the work on either side', () => {
    const day = [
      ev('11:00', '12:00', 'Design sync', 4),
      ev('12:00', '13:00', 'Lunch'),
      ev('13:00', '14:00', 'Planning', 5),
    ]
    expect(has(day, 'insufficient_recovery')).toBe(false)
  })

  it('a workout or a free block rests too', () => {
    expect(
      has(
        [ev('10:00', '11:00', 'Sync', 4), ev('11:00', '12:00', 'Gym'), ev('12:00', '13:00', 'Review', 4)],
        'insufficient_recovery',
      ),
    ).toBe(false)
  })

  it('still flags work with no break at all', () => {
    const day = [
      ev('09:00', '10:00', 'Sync one', 4),
      ev('10:00', '11:00', 'Sync two', 4),
      ev('11:00', '12:00', 'Sync three', 4),
    ]
    expect(flagsOf(day).find(f => f.ruleId === 'insufficient_recovery')?.severity).toBe('critical')
  })
})

describe('double booking is not a recovery problem', () => {
  const overlapping = [ev('10:00', '11:00', 'Product sync', 4), ev('10:30', '11:30', 'Customer call', 4)]

  it('is reported as overcommitment, not as missing recovery', () => {
    expect(has(overlapping, 'insufficient_recovery')).toBe(false)
    const flag = flagsOf(overlapping).find(f => f.ruleId === 'overcommitment')
    expect(flag?.severity).toBe('critical')
    expect(flag?.detail).toBe("Tuesday has 30m of work booked on top of other work — you can't be in both.")
    expect(flag?.detail).toContain('on top of other work')
  })

  it('warns at 15 minutes of overlap and stays quiet below it', () => {
    expect(
      flagsOf([ev('10:00', '11:00', 'A sync', 4), ev('10:45', '11:45', 'B sync', 4)]).find(
        f => f.ruleId === 'overcommitment',
      )?.severity,
    ).toBe('warning')
    expect(
      has([ev('10:00', '11:00', 'A sync', 4), ev('10:50', '11:50', 'B sync', 4)], 'overcommitment'),
    ).toBe(false)
  })

  it('does not count back-to-back events, or a lunch overlapping a meeting', () => {
    expect(
      has([ev('10:00', '11:00', 'A sync', 4), ev('11:00', '12:00', 'B sync', 4)], 'overcommitment'),
    ).toBe(false)
    expect(
      has([ev('12:00', '13:00', 'Lunch'), ev('12:00', '13:00', 'Customer lunch call', 3)], 'overcommitment'),
    ).toBe(false)
  })

  it('says so in Portuguese too', () => {
    const flag = flagsOf(overlapping, PT_BR_COPY).find(f => f.ruleId === 'overcommitment')
    expect(flag?.detail).toContain('em cima de outro')
  })

  it('a meeting on top of a focus block is double booking', () => {
    const day = [ev('13:00', '16:00', 'Deep work'), ev('14:00', '15:30', 'Team retro', 8)]
    expect(has(day, 'insufficient_recovery')).toBe(false)
    expect(has(day, 'overcommitment')).toBe(true)
  })

  it('overlapMinutes: nested, partial, three-way and touching', () => {
    const t = (s: string, e: string) => ev(s, e, 'x')
    expect(overlapMinutes([t('09:00', '12:00'), t('10:00', '11:00')])).toBe(60)
    expect(overlapMinutes([t('09:00', '10:00'), t('09:30', '10:30')])).toBe(30)
    expect(overlapMinutes([t('10:00', '11:00'), t('10:30', '11:30'), t('11:00', '12:00')])).toBe(60)
    expect(overlapMinutes([t('09:00', '10:00'), t('10:00', '11:00')])).toBe(0)
    expect(overlapMinutes([])).toBe(0)
  })
})

describe('preparing is not the event', () => {
  const stakes = (events: CalendarEvent[]) => flagsOf(events).find(f => f.ruleId === 'stacked_stakes')

  it('"Board prep" next to "Board meeting" is one high-stakes event, not two', () => {
    expect(
      stakes([ev('09:00', '11:00', 'Board prep'), ev('15:00', '17:00', 'Board meeting', 9)]),
    ).toBeUndefined()
  })

  it('also in Portuguese and for rehearsals', () => {
    expect(
      stakes([
        ev('09:00', '10:00', 'Preparação da reunião de diretoria'),
        ev('15:00', '17:00', 'Reunião de diretoria', 9),
      ]),
    ).toBeUndefined()
    expect(
      stakes([ev('09:00', '10:00', 'Demo rehearsal'), ev('15:00', '16:00', 'Customer demo', 8)]),
    ).toBeUndefined()
  })

  it('two real high-stakes events still stack', () => {
    expect(
      stakes([ev('09:00', '11:00', 'Board meeting', 9), ev('13:00', '14:30', 'Investor update', 7)]),
    ).toBeDefined()
  })
})
