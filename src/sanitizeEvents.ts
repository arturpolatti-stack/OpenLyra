/**
 * Input hygiene for the engine's entry points.
 *
 * - Events with malformed dates or times are dropped (they would otherwise
 *   produce NaN minutes and silently disable every rule).
 * - Events that cross midnight (end before start) are clamped to the end of
 *   their start day, so durations are never negative.
 * - `attendees` and `location` are normalised, so a host that omits them
 *   (plain JavaScript, a loosely typed bridge) cannot crash the rules.
 *
 * Contract: `CalendarEvent.id` must be unique per occurrence. Calendar APIs
 * that reuse one id for every occurrence of a recurring event must be mapped
 * to distinct ids by the host.
 */

import type { CalendarEvent } from './types'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]?\d|2[0-3]):[0-5]\d$/

const isValidDate = (s: unknown): s is string =>
  typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))

const isValidTime = (s: unknown): s is string => typeof s === 'string' && TIME_RE.test(s)

const toMinutes = (t: string): number => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function sanitizeEvents(events: CalendarEvent[]): CalendarEvent[] {
  const out: CalendarEvent[] = []
  for (const e of events) {
    if (!e || typeof e.id !== 'string' || typeof e.title !== 'string') continue
    if (!isValidDate(e.date)) continue
    const base: CalendarEvent = {
      ...e,
      attendees: Array.isArray(e.attendees) ? e.attendees.filter(a => typeof a === 'string') : [],
      location: typeof e.location === 'string' ? e.location : null,
    }
    if (e.isAllDay) { out.push(base); continue }
    if (!isValidTime(e.startTime) || !isValidTime(e.endTime)) continue

    // Crosses midnight: keep the part that falls on the start day.
    out.push(toMinutes(e.endTime) < toMinutes(e.startTime) ? { ...base, endTime: '24:00' } : base)
  }
  return out
}
