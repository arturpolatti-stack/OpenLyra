/**
 * Randomised check of the engine's input boundary. No property-testing
 * library: a small seeded generator keeps the dependency list empty and every
 * failure reproducible (the failing seed is in the assertion message).
 *
 * Invariants, for any input a host could send:
 *   1. sanitizeEvents and analyzeWeek never throw;
 *   2. every surviving event has a real date, valid times and 0 <= duration <= 24h;
 *   3. ids are unique;
 *   4. sanitising twice changes nothing;
 *   5. no number in the week analysis is NaN or negative.
 */

import { analyzeWeek, type CalendarEvent } from './rulesEngine'
import { sanitizeEvents } from './sanitizeEvents'

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Rand = () => number
const pick = <T>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
const int = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
const pad = (n: number) => String(n).padStart(2, '0')

const JUNK: readonly unknown[] = [
  undefined,
  null,
  0,
  42,
  NaN,
  '',
  'x',
  true,
  {},
  [],
  '99:99',
  '24:00',
  '2026-13-45',
]

function date(r: Rand): unknown {
  if (r() < 0.08) return pick(r, JUNK)
  return `${pick(r, [2026, 2027])}-${pad(int(r, 1, 12))}-${pad(int(r, 1, 28))}`
}

function time(r: Rand, allow24: boolean): unknown {
  if (r() < 0.08) return pick(r, JUNK)
  if (allow24 && r() < 0.05) return '24:00'
  return `${pad(int(r, 0, 23))}:${pad(pick(r, [0, 15, 30, 45]))}`
}

function event(r: Rand, i: number): CalendarEvent {
  const e: Record<string, unknown> = {
    id: r() < 0.3 ? 'same' : r() < 0.05 ? pick(r, JUNK) : `e${i}`,
    title:
      r() < 0.05
        ? pick(r, JUNK)
        : pick(r, ['Sync', 'Deep work', 'Lunch', 'Flight', 'Board meeting', '', 'Gym', 'x'.repeat(600)]),
    date: date(r),
    startTime: time(r, false),
    endTime: time(r, true),
    location: r() < 0.5 ? null : pick(r, ['Room 1', 5, undefined]),
    attendees: r() < 0.1 ? pick(r, JUNK) : Array.from({ length: int(r, 0, 12) }, (_, k) => `p${k}@x.com`),
  }
  if (r() < 0.2) e.endDate = date(r)
  if (r() < 0.1) e.isAllDay = true
  if (r() < 0.05) e.attendeeDetails = pick(r, JUNK)
  return e as unknown as CalendarEvent
}

const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

const SEEDS = Array.from({ length: 400 }, (_, i) => 1000 + i)

describe('sanitizeEvents and analyzeWeek on random input', () => {
  it.each(SEEDS)('holds every invariant (seed %i)', seed => {
    const r = rng(seed)
    const input = Array.from({ length: int(r, 0, 12) }, (_, i) => event(r, i))

    const out = sanitizeEvents(input)

    for (const e of out) {
      expect(Number.isNaN(Date.parse(`${e.date}T00:00:00Z`)), `date ${e.date}`).toBe(false)
      if (e.isAllDay) continue
      expect(e.startTime).toMatch(/^(?:[01]?\d|2[0-3]):[0-5]\d$/)
      expect(e.endTime).toMatch(/^(?:(?:[01]?\d|2[0-3]):[0-5]\d|24:00)$/)
      const d = minutes(e.endTime) - minutes(e.startTime)
      expect(d, `${e.id} ${e.startTime}-${e.endTime}`).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(24 * 60)
    }

    expect(new Set(out.map(e => e.id)).size, 'ids are unique').toBe(out.length)
    expect(sanitizeEvents(out), 'idempotent').toEqual(out)

    const week = analyzeWeek(input)
    for (const day of week.days) {
      expect(Number.isFinite(day.totalWorkMinutes)).toBe(true)
      expect(Number.isFinite(day.totalMeetingMinutes)).toBe(true)
      expect(day.totalWorkMinutes).toBeGreaterThanOrEqual(0)
      expect(day.totalMeetingMinutes).toBeGreaterThanOrEqual(0)
    }
  })
})
