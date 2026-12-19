/**
 * Times that fit: scans the days the person names for a window of the length they need and keeps
 * only those the person's own rules judge `clean`. It proposes nothing else and books nothing.
 * "Suggest nothing" is a valid answer: an empty list means no time on those days costs nothing.
 *
 * Built on `compareSlots`, so every pending invite, away day, off-hours and non-work-day rule
 * already applies; the host passes the whole merged week (every calendar the person uses).
 */

import { compareSlots, DEFAULT_WHAT_IF_RULES, type Impact, type Slot, type WhatIfOptions } from './whatIf'
import { getPersonRuleOverrides } from './personRules'

export const MAX_SUGGEST_DATES = 14
export const DEFAULT_SUGGESTIONS = 3

export interface SuggestRequest {
  /** Days to look at, YYYY-MM-DD (at most 14). The day of the invite, and any other day that could take it. */
  dates: string[]
  /** How long the meeting is, in minutes (5 to 480). */
  durationMin: number
  /** Earliest start and latest end, HH:MM. Default: the person's day (`dayStart`–`dayEnd`). */
  from?: string
  to?: string
  /** Candidate start times every this many minutes (5 to 120, default 30). */
  stepMin?: number
  /** At most this many suggestions (default 3). */
  max?: number
  /** Passed to the slots, so the meeting is judged as the host knows it (default: two people). */
  attendees?: string[]
  title?: string
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const fromMin = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const validDate = (d: unknown): d is string =>
  typeof d === 'string' && DATE_RE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
const intIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

/**
 * The clean times, best first and not overlapping each other (so they are real alternatives, not
 * the same hour shifted by half an hour). An unusable request, a day with nothing free that keeps
 * the rules, or no consent to anything simply gives `[]`. Never throws.
 */
export function suggestSlots(
  week: Parameters<typeof compareSlots>[0],
  request: SuggestRequest,
  options: WhatIfOptions = {},
): Impact[] {
  const { dates, durationMin } = request
  if (!Array.isArray(dates) || dates.length === 0 || !dates.every(validDate)) return []
  if (!intIn(durationMin, 5, 480)) return []
  const step = request.stepMin ?? 30
  if (!intIn(step, 5, 120)) return []
  const max = request.max ?? DEFAULT_SUGGESTIONS
  if (!intIn(max, 1, 20)) return []

  const rules = { ...DEFAULT_WHAT_IF_RULES, ...getPersonRuleOverrides(), ...options.rules }
  const from = request.from ?? rules.dayStart
  const to = request.to ?? rules.dayEnd
  if (!TIME_RE.test(from) || !TIME_RE.test(to)) return []

  const slots: Slot[] = []
  for (const date of [...new Set(dates)].slice(0, MAX_SUGGEST_DATES)) {
    for (let start = toMin(from); start + durationMin <= toMin(to); start += step) {
      slots.push({
        date,
        startTime: fromMin(start),
        endTime: fromMin(start + durationMin),
        ...(request.attendees ? { attendees: request.attendees } : {}),
        ...(request.title ? { title: request.title } : {}),
      })
    }
  }
  if (slots.length === 0) return []

  const chosen: Impact[] = []
  for (const impact of compareSlots(week, slots, options).ranked) {
    if (impact.verdict !== 'clean') break // ranked best first: nothing clean after the first costly one
    const overlaps = chosen.some(
      c =>
        c.slot.date === impact.slot.date &&
        toMin(c.slot.startTime) < toMin(impact.slot.endTime) &&
        toMin(impact.slot.startTime) < toMin(c.slot.endTime),
    )
    if (!overlaps) chosen.push(impact)
    if (chosen.length >= max) break
  }
  return chosen
}
