/**
 * Input hygiene for the engine's entry points.
 *
 * - Events with malformed dates or times are dropped (they would otherwise
 *   produce NaN minutes and silently disable every rule).
 * - Events the person declined (`selfResponseStatus: 'declined'`) are dropped: they are not
 *   attending, so such an event takes no time, makes no overlap and adds no load.
 * - Events that cross midnight are split into one piece per day, so each day
 *   carries only the load that falls on it and durations are never negative.
 *   The first piece ends at `24:00`, middle days run `00:00` to `24:00`, and
 *   the last runs from `00:00` to the original end. Pieces after the first get
 *   the id `<id>+<n>d`. The end day is `endDate` when it is valid and not
 *   before `date`; without it, an `endTime` before `startTime` means the next
 *   day. At most `MAX_SPAN_DAYS` days are kept; All-day events are not split.
 *   An event that lasts a day or more (a conference, an offsite) counts only the working day
 *   (09:00-18:00) on the days in between, and from its start to 18:00 on the first day and from
 *   09:00 on the last, so the night is never a 24-hour block of load.
 * - `attendees`, `attendeeDetails` and `location` are normalised, so a host
 *   that omits them or sends the wrong type (plain JavaScript, a loosely typed
 *   bridge) cannot crash the rules. All-day events get `00:00`-`24:00` times
 *   when theirs are missing or malformed.
 *
 * - Ids that appear more than once (calendar APIs often reuse one id for
 *   every occurrence of a recurring event) are made unique, so occurrences
 *   are never merged. Every holder of a duplicated id becomes
 *   `<id>@<date>T<start>` (`<id>@<date>` for all-day events), plus `#n` when
 *   even that collides. The result does not depend on the order of the input.
 *   Hosts that already send unique ids are unaffected.
 *
 * - Size limits, because titles, places and guest lists come from other people's invites:
 *   at most `MAX_EVENTS` events are read (the first ones, in input order), and `title`, `location`, ids
 *   and each guest are cut to `MAX_TEXT` characters, `description` to `MAX_DESCRIPTION`, and a guest list
 *   to `MAX_ATTENDEES` entries. A huge invite can then never stall the engine, and a 500-person
 *   meeting still counts as a large one.
 *
 * Time model: `date`, `startTime` and `endTime` are the person's local
 * wall-clock values (floating time). The engine never converts time zones
 * and never reads the device clock, so DST changes and travel cannot shift
 * an event; the host must supply local times for the calendar it shows.
 */

import type { CalendarEvent } from './types'

export const MAX_EVENTS = 2000
export const MAX_TEXT = 500
export const MAX_DESCRIPTION = 2000
export const MAX_ATTENDEES = 500

const cut = (s: string, max = MAX_TEXT): string => (s.length > max ? s.slice(0, max) : s)

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]?\d|2[0-3]):[0-5]\d$/

const isValidDate = (s: unknown): s is string =>
  typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))

const isValidTime = (s: unknown): s is string => typeof s === 'string' && TIME_RE.test(s)
/** An event may end at `24:00` (midnight at the end of its day); the engine itself writes it when splitting. */
const isValidEndTime = (s: unknown): s is string => s === '24:00' || isValidTime(s)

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

const RESPONSES = ['accepted', 'declined', 'tentative', 'needsAction'] as const
type AttendeeDetail = NonNullable<CalendarEvent['attendeeDetails']>[number]

/** Returns undefined when the field is absent or not a list; otherwise well-formed entries only. */
function cleanAttendeeDetails(v: unknown): AttendeeDetail[] | undefined {
  if (!Array.isArray(v)) return undefined
  return v
    .slice(0, MAX_ATTENDEES)
    .filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null)
    .map(d => ({
      name: typeof d.name === 'string' ? cut(d.name) : '',
      optional: d.optional === true,
      responseStatus: RESPONSES.find(r => r === d.responseStatus) ?? 'needsAction',
      isExternal: d.isExternal === true,
    }))
}

/** A timed event is cut after this many days, so one bad `endDate` cannot flood the engine. */
const MAX_SPAN_DAYS = 14

/** The working day that the middle of a multi-day event counts. Matches the what-if defaults. */
const WORKDAY_START = '09:00'
const WORKDAY_END = '18:00'

const DAY_MS = 86_400_000
const dayNumber = (date: string): number => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)

/** How many midnights the event crosses (0 = stays on its start day). */
function midnightsCrossed(e: CalendarEvent): number {
  if (isValidDate(e.endDate) && e.endDate > e.date) return dayNumber(e.endDate) - dayNumber(e.date)
  return toMinutes(e.endTime) < toMinutes(e.startTime) ? 1 : 0
}

/** Splits an event at every midnight it crosses; others pass through unchanged. */
function splitAtMidnight(e: CalendarEvent): CalendarEvent[] {
  if (e.isAllDay) return [e]
  const rest: CalendarEvent = { ...e }
  delete rest.endDate // each piece is a single-day event, so re-sanitising is a no-op
  const crossed = Math.min(midnightsCrossed(e), MAX_SPAN_DAYS - 1)
  if (crossed === 0) return [rest]
  // A stretch of a day or more (a conference, an offsite) is not busy through the night: the days in
  // between count only the working day, so the night is never one 24-hour block of load.
  const multiDay = midnightsCrossed(e) * 1440 + toMinutes(e.endTime) - toMinutes(e.startTime) >= 1440
  const dayEnds = (start: string) => (toMinutes(start) < toMinutes(WORKDAY_END) ? WORKDAY_END : '24:00')
  const pieces: CalendarEvent[] = [{ ...rest, endTime: multiDay ? dayEnds(e.startTime) : '24:00' }]
  for (let n = 1; n <= crossed; n++) {
    const last = n === crossed && midnightsCrossed(e) <= MAX_SPAN_DAYS - 1
    const closing = toMinutes(e.endTime) <= toMinutes(WORKDAY_START) // ends before the day starts: only the morning
    pieces.push({
      ...rest,
      id: `${e.id}+${n}d`,
      date: addDays(e.date, n),
      startTime: multiDay && !(last && closing) ? WORKDAY_START : '00:00',
      endTime: last ? e.endTime : multiDay ? WORKDAY_END : '24:00',
    })
  }
  return pieces
}

const normTitle = (t: string): string => t.toLowerCase().replace(/\s+/g, ' ').trim()
const emailSet = (e: CalendarEvent): Set<string> =>
  new Set(e.attendees.map(a => a.toLowerCase().trim()).filter(Boolean))

/** Two copies of one event: same title, day and times, and the same global id, or from two calendars, or sharing at least two people. */
function sameEvent(a: CalendarEvent, b: CalendarEvent): boolean {
  if (a.uid && b.uid) return a.uid === b.uid // a global id decides, either way
  if (a.calendarId && b.calendarId && a.calendarId !== b.calendarId) return true
  const mine = emailSet(a)
  let shared = 0
  for (const x of emailSet(b)) if (mine.has(x)) shared++
  return shared >= 2
}

const definite = (s: CalendarEvent['selfResponseStatus']): boolean => s === 'accepted' || s === 'tentative'

/** One event out of two copies: the one that knows more, with what the other knows filled in. */
function mergeCopies(a: CalendarEvent, b: CalendarEvent): CalendarEvent {
  const [keep, other] = b.attendees.length > a.attendees.length ? [b, a] : [a, b]
  const merged: CalendarEvent = { ...keep }
  if (!definite(keep.selfResponseStatus) && definite(other.selfResponseStatus)) {
    merged.selfResponseStatus = other.selfResponseStatus
    delete merged.isPending
  }
  if (!merged.attendeeDetails && other.attendeeDetails) merged.attendeeDetails = other.attendeeDetails
  if (merged.location === null && other.location !== null) merged.location = other.location
  if (merged.description === undefined && other.description !== undefined)
    merged.description = other.description
  if (other.isOrganizer && merged.isOrganizer === undefined) merged.isOrganizer = true
  return merged
}

/**
 * The same event present in two calendars (an Outlook invite that also shows in iCloud, a work event
 * mirrored to a personal calendar) counts once; two copies would double the meeting time and invent
 * overlaps. Copies need the same title, day and times; then a shared `uid`, calendars that differ, or
 * two people in common say they are one. Two events with different `uid`s are never merged.
 */
function mergeMirrored(events: CalendarEvent[]): CalendarEvent[] {
  const buckets = new Map<string, CalendarEvent[]>()
  const result: CalendarEvent[] = []
  for (const e of events) {
    const key = [
      normTitle(e.title),
      e.date,
      e.endDate ?? '',
      e.startTime,
      e.endTime,
      e.isAllDay ? 'allday' : '',
    ].join('|')
    const bucket = buckets.get(key) ?? []
    const at = bucket.findIndex(other => sameEvent(other, e))
    if (at === -1) {
      bucket.push(e)
      buckets.set(key, bucket)
      result.push(e)
      continue
    }
    const merged = mergeCopies(bucket[at], e)
    result[result.indexOf(bucket[at])] = merged
    bucket[at] = merged
  }
  return result
}

export function sanitizeEvents(events: CalendarEvent[]): CalendarEvent[] {
  const out: CalendarEvent[] = []
  for (const e of events) {
    if (!e || typeof e.id !== 'string' || typeof e.title !== 'string') continue
    if (!isValidDate(e.date)) continue
    if (e.selfResponseStatus === 'declined') continue
    if (out.length >= MAX_EVENTS) break
    const base: CalendarEvent = {
      ...e,
      id: cut(e.id),
      title: cut(e.title),
      attendees: Array.isArray(e.attendees)
        ? e.attendees
            .slice(0, MAX_ATTENDEES)
            .filter(a => typeof a === 'string')
            .map(a => cut(a))
        : [],
      location: typeof e.location === 'string' ? cut(e.location) : null,
    }
    if (typeof e.description === 'string') base.description = cut(e.description, MAX_DESCRIPTION)
    else delete base.description
    if (typeof e.uid === 'string') base.uid = cut(e.uid)
    else delete base.uid
    if (typeof e.calendarId === 'string') base.calendarId = cut(e.calendarId)
    else delete base.calendarId
    if (typeof e.seriesId === 'string' && e.seriesId) base.seriesId = cut(e.seriesId)
    else delete base.seriesId
    const details = cleanAttendeeDetails(e.attendeeDetails)
    if (details) base.attendeeDetails = details
    else delete base.attendeeDetails

    if (e.isAllDay) {
      // Times carry no meaning for all-day events, but rules still read them.
      out.push({
        ...base,
        startTime: isValidTime(e.startTime) ? e.startTime : '00:00',
        endTime: isValidEndTime(e.endTime) ? e.endTime : '24:00',
      })
      continue
    }
    if (!isValidTime(e.startTime) || !isValidEndTime(e.endTime)) continue

    out.push(base)
  }
  // Ids are made unique first, so continuations inherit unique ids too.
  return disambiguateIds(mergeMirrored(out)).flatMap(splitAtMidnight)
}
