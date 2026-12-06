/**
 * Input hygiene for the engine's entry points.
 *
 * - Events with malformed dates or times are dropped (they would otherwise
 *   produce NaN minutes and silently disable every rule).
 * - Events that cross midnight (end before start) are clamped to the end of
 *   their start day, so durations are never negative.
 */

import type { CalendarEvent } from './rulesEngine'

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
    if (e.isAllDay) { out.push(e); continue }
    if (!isValidTime(e.startTime) || !isValidTime(e.endTime)) continue

    if (toMinutes(e.endTime) < toMinutes(e.startTime)) {
      // Crosses midnight: keep the part that falls on the start day.
      out.push({ ...e, endTime: '24:00' })
    } else {
      out.push(e)
    }
  }
  return out
}
