/**
 * Time and formatting helpers shared by the rules.
 */

import { memo } from './memo'
import type { CalendarEvent } from './types'
import { THRESHOLDS } from './thresholds'

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function durationMinutes(event: CalendarEvent): number {
  return Math.max(0, toMinutes(event.endTime) - toMinutes(event.startTime))
}

/** By "locale date": formatting a date is slow, and an analysis names the same few days over and over. */
const weekdayIn = memo(key => {
  const [locale, date] = key.split(' ')
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'long', timeZone: 'UTC' })
})

/**
 * Weekday name of a calendar date (`YYYY-MM-DD`). Computed in UTC so the
 * result never depends on the device's time zone or DST rules.
 */
export function weekdayName(date: string, locale: string): string {
  return weekdayIn(`${locale} ${date}`)
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h${m}m`
}

/** Returns sorted events for a day, filtering all-day events */
export function timedEvents(events: CalendarEvent[]): CalendarEvent[] {
  return events.filter(e => !e.isAllDay).sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
}

/**
 * Minutes during which more than one of these events is happening: the sum of
 * their durations minus the time they cover once. Events booked back to back
 * do not overlap; two events booked at the same time overlap by their shared time.
 */
export function overlapMinutes(events: CalendarEvent[]): number {
  const sorted = [...events].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
  let covered = 0
  let total = 0
  let cursorEnd = -Infinity
  for (const e of sorted) {
    const start = toMinutes(e.startTime)
    const end = toMinutes(e.endTime)
    if (end <= start) continue
    total += end - start
    covered += Math.max(0, end - Math.max(start, cursorEnd))
    cursorEnd = Math.max(cursorEnd, end)
  }
  return total - covered
}

/** Gap in minutes between two events (negative = overlap) */
export function gapBetween(a: CalendarEvent, b: CalendarEvent): number {
  return toMinutes(b.startTime) - toMinutes(a.endTime)
}

/** Compute gap segments in a workday (08:00–20:00) between events */
export function workdayGaps(events: CalendarEvent[]): number[] {
  const sorted = timedEvents(events)
  const WORKDAY_START = THRESHOLDS.workday.startMin
  const WORKDAY_END = THRESHOLDS.workday.endMin

  const freeSegments: number[] = []
  let cursor = WORKDAY_START

  for (const e of sorted) {
    const start = Math.max(toMinutes(e.startTime), WORKDAY_START)
    const end = Math.min(toMinutes(e.endTime), WORKDAY_END)
    if (start > cursor) freeSegments.push(start - cursor)
    cursor = Math.max(cursor, end)
  }

  if (cursor < WORKDAY_END) freeSegments.push(WORKDAY_END - cursor)
  return freeSegments.filter(g => g > 0)
}

/**
 * Free minutes just before and just after a block among the day's sorted
 * timed events. A side with no neighbouring event reports `noNeighbourMargin`.
 */
export function blockMargins(
  sorted: CalendarEvent[],
  block: CalendarEvent,
): { marginBefore: number; marginAfter: number } {
  const blockStart = toMinutes(block.startTime)
  const blockEnd = toMinutes(block.endTime)
  const prevEvent = sorted.filter(e => toMinutes(e.endTime) <= blockStart).slice(-1)[0]
  const nextEvent = sorted.filter(e => toMinutes(e.startTime) >= blockEnd)[0]
  return {
    marginBefore: prevEvent ? blockStart - toMinutes(prevEvent.endTime) : THRESHOLDS.noNeighbourMargin,
    marginAfter: nextEvent ? toMinutes(nextEvent.startTime) - blockEnd : THRESHOLDS.noNeighbourMargin,
  }
}
