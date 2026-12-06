import { afterEach, describe, expect, it } from 'vitest'
import { analyzeWeek, EN_COPY, PT_BR_COPY, type CalendarEvent } from './index'

// Minimal declaration: the engine itself is platform-neutral and has no Node types.
declare const process: { env: Record<string, string | undefined> }

// The engine works on local wall-clock values. Whatever the machine's zone,
// the same input must give the same output (no device-clock or DST effects).
const ZONES = [
  'UTC',
  'America/Sao_Paulo',
  'America/Los_Angeles',
  'Pacific/Kiritimati',
  'Pacific/Pago_Pago',
  'Asia/Kolkata',
]
const original = process.env.TZ
afterEach(() => {
  if (original === undefined) delete process.env.TZ
  else process.env.TZ = original
})

describe('time zone independence', () => {
  it.each(ZONES)('names weekdays correctly in %s', zone => {
    process.env.TZ = zone
    // 2026-06-01 is a Monday; 2026-03-08 and 2026-11-01 are US DST change days.
    expect(EN_COPY.dayLabel('2026-06-01')).toBe('Monday')
    expect(EN_COPY.dayLabel('2026-03-08')).toBe('Sunday')
    expect(EN_COPY.dayLabel('2026-11-01')).toBe('Sunday')
    expect(PT_BR_COPY.dayLabel('2026-06-01')).toBe('Segunda-feira')
  })

  it('gives identical analyses in every zone, including across a DST change', () => {
    const day = (date: string): CalendarEvent[] => [
      {
        id: `${date}-a`,
        title: 'Board meeting',
        date,
        startTime: '09:00',
        endTime: '12:00',
        location: null,
        attendees: ['a@x.com', 'b@x.com'],
      },
      {
        id: `${date}-b`,
        title: 'Client presentation',
        date,
        startTime: '12:10',
        endTime: '15:00',
        location: null,
        attendees: ['c@x.com'],
      },
      {
        id: `${date}-c`,
        title: 'Planning workshop',
        date,
        startTime: '15:05',
        endTime: '19:00',
        location: null,
        attendees: ['d@x.com'],
      },
    ]
    const week = [...day('2026-03-07'), ...day('2026-03-08'), ...day('2026-03-09')] // DST starts 8 March in the US
    const outputs = ZONES.map(zone => {
      process.env.TZ = zone
      return JSON.stringify(analyzeWeek(week))
    })
    expect(new Set(outputs).size).toBe(1)
  })
})
