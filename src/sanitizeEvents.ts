/**
 * Input hygiene for the engine's entry points.
 *
 * - Events with malformed dates or times are dropped (they would otherwise
 *   produce NaN minutes and silently disable every rule).
 * - Events that cross midnight (end before start) are split in two: the part
 *   on the start day ends at `24:00`, and a continuation on the next day
 *   (id `<id>+1d`) runs from `00:00` to the original end. Durations are never
 *   negative and each day carries only the load that falls on it. The type has
 *   no end date, so an event spans at most one midnight.
 * - `attendees` and `location` are normalised, so a host that omits them
 *   (plain JavaScript, a loosely typed bridge) cannot crash the rules.
 *
 * - Ids that appear more than once (calendar APIs often reuse one id for
 *   every occurrence of a recurring event) are made unique, so occurrences
 *   are never merged. Every holder of a duplicated id becomes
 *   `<id>@<date>T<start>` (`<id>@<date>` for all-day events), plus `#n` when
 *   even that collides. The result does not depend on the order of the input.
 *   Hosts that already send unique ids are unaffected.
 *
 * Time model: `date`, `startTime` and `endTime` are the person's local
 * wall-clock values (floating time). The engine never converts time zones
 * and never reads the device clock, so DST changes and travel cannot shift
 * an event; the host must supply local times for the calendar it shows.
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

function occurrenceKey(e: CalendarEvent): string {
  return e.isAllDay ? `${e.id}@${e.date}` : `${e.id}@${e.date}T${e.startTime}`
}

/** Gives every event a unique id without changing ids that are already unique. */
function disambiguateIds(events: CalendarEvent[]): CalendarEvent[] {
  const counts = new Map<string, number>()
  for (const e of events) counts.set(e.id, (counts.get(e.id) ?? 0) + 1)
  if (![...counts.values()].some(n => n > 1)) return events

  const seen = new Map<string, number>()
  return events.map(e => {
    if ((counts.get(e.id) ?? 0) < 2) return e
    const key = occurrenceKey(e)
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    return { ...e, id: n === 1 ? key : `${key}#${n}` }
  })
}

const nextDate = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/** Splits an overnight event at midnight; other events pass through unchanged. */
function splitAtMidnight(e: CalendarEvent): CalendarEvent[] {
  if (e.isAllDay || toMinutes(e.endTime) >= toMinutes(e.startTime)) return [e]
  return [
    { ...e, endTime: '24:00' },
    { ...e, id: `${e.id}+1d`, date: nextDate(e.date), startTime: '00:00' },
  ]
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
    if (e.isAllDay) {
      out.push(base)
      continue
    }
    if (!isValidTime(e.startTime) || !isValidTime(e.endTime)) continue

    out.push(base)
  }
  // Ids are made unique first, so continuations inherit unique ids too.
  return disambiguateIds(out).flatMap(splitAtMidnight)
}
