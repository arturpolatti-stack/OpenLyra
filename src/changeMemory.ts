/**
 * What the person answers when Lyra proposes a change, kept on the device, so the next proposal fits them better.
 *
 * Three things are learned, all of them readable in `getChangeAnswers()` and none of them final:
 *  - a change they turned down is not offered again: that event stays out of that place, and after a second
 *    no it is left alone for a month;
 *  - an event they keep saying no about, by its title, costs more to propose;
 *  - the kinds of change, the parts of the day and the other-day moves they turn down cost more, the ones
 *    they make cost less.
 *
 * It changes the order of what is proposed. It never hides a warning, and never changes one.
 */

import type { Change, ChangeKind } from './decide'
import { getStorage } from './storage'
import { toMinutes } from './time'

const KEY = 'lyra_change_answers'
const MAX_ENTRIES = 200
const DAY_MS = 86_400_000

/** Older answers no longer count: people's weeks change. */
export const CHANGE_MEMORY_DAYS = 90
/** How long an event is left alone after `REFUSALS_BEFORE_LEAVING` answers of no. */
const LEFT_ALONE_DAYS = 30
const REFUSALS_BEFORE_LEAVING = 2

/** `undone`: made, then put back. It counts as a no. */
export type ChangeAnswer = 'made' | 'refused' | 'undone'

const KINDS: readonly ChangeKind[] = ['move', 'shorten', 'decline', 'ask']
const ANSWERS: readonly ChangeAnswer[] = ['made', 'refused', 'undone']

export interface ChangeRecord {
  ts: number
  answer: ChangeAnswer
  kind: ChangeKind
  eventId: string
  /** The event's title in lower case, without punctuation. */
  title: string
  from: { date: string; startTime: string }
  /** Where it would go. Absent for an invite to decline. */
  to?: { date: string; startTime: string }
}

const titleKey = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isPlace(v: unknown): v is { date: string; startTime: string } {
  if (typeof v !== 'object' || v === null) return false
  const p = v as { date?: unknown; startTime?: unknown }
  return (
    typeof p.date === 'string' &&
    DATE_RE.test(p.date) &&
    typeof p.startTime === 'string' &&
    TIME_RE.test(p.startTime)
  )
}

function isRecord(v: unknown): v is ChangeRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as ChangeRecord
  return (
    typeof r.ts === 'number' &&
    ANSWERS.includes(r.answer) &&
    KINDS.includes(r.kind) &&
    typeof r.eventId === 'string' &&
    typeof r.title === 'string' &&
    isPlace(r.from) &&
    (r.to === undefined || isPlace(r.to))
  )
}

/** Stored JSON is untrusted: keep only well-formed entries. */
function load(): ChangeRecord[] {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isRecord) : []
  } catch {
    return []
  }
}

/** Remembers the answer to a proposal, one entry for each of its changes. */
export function recordChangeAnswer(
  changes: readonly Change[],
  answer: ChangeAnswer,
  now: number = Date.now(),
): void {
  if (!ANSWERS.includes(answer)) return
  const added = changes.map((c): ChangeRecord => ({
    ts: now,
    answer,
    kind: c.kind,
    eventId: c.eventId,
    title: titleKey(c.title),
    from: { date: c.from.date, startTime: c.from.startTime },
    ...(c.to ? { to: { date: c.to.date, startTime: c.to.startTime } } : {}),
  }))
  try {
    getStorage().setItem(KEY, JSON.stringify([...load(), ...added].slice(-MAX_ENTRIES)))
  } catch {
    /* storage unavailable: the answer is not remembered */
  }
}

/** Everything remembered, newest first. */
export const getChangeAnswers = (): ChangeRecord[] => load().reverse()

/** Forgets every answer. */
export function resetChangeAnswers(): void {
  try {
    getStorage().removeItem(KEY)
  } catch {
    /* storage unavailable: nothing to forget */
  }
}

type PartOfDay = 'early' | 'morning' | 'midday' | 'afternoon' | 'evening'

function partOfDay(startTime: string): PartOfDay {
  const at = toMinutes(startTime)
  if (at < 9 * 60) return 'early'
  if (at < 12 * 60) return 'morning'
  if (at < 14 * 60) return 'midday'
  return at < 18 * 60 ? 'afternoon' : 'evening'
}

/** At most this much, in points of effort, for each thing learned. */
const TITLE_WEIGHT = 8
const HABIT_WEIGHT = 5

/** From -1 (always yes) to 1 (always no). A single answer moves it by a third, so no one answer decides. */
function lean(records: ChangeRecord[]): number {
  const no = records.filter(r => r.answer !== 'made').length
  return records.length === 0 ? 0 : (2 * no - records.length) / (records.length + 2)
}

/**
 * How the person's past answers weigh on a change: points to add to its effort (negative when they tend to
 * say yes), or `null` when they already said no to it.
 */
export function changeBias(now: number = Date.now()): (change: Change) => number | null {
  const records = load().filter(r => r.ts <= now && r.ts > now - CHANGE_MEMORY_DAYS * DAY_MS)
  if (records.length === 0) return () => 0
  return change => {
    const { to } = change
    const refusals = records.filter(
      r => r.eventId === change.eventId && r.answer !== 'made' && r.ts > now - LEFT_ALONE_DAYS * DAY_MS,
    )
    if (refusals.length >= REFUSALS_BEFORE_LEAVING) return null
    // A no to one time is a no to that part of that day, not to its every half hour in turn.
    const same = (r: ChangeRecord) =>
      r.kind === change.kind &&
      r.to?.date === to?.date &&
      (!r.to || !to || partOfDay(r.to.startTime) === partOfDay(to.startTime))
    if (refusals.some(same)) return null

    const title = titleKey(change.title)
    const like = (keep: (r: ChangeRecord) => boolean) => lean(records.filter(keep))
    let points =
      TITLE_WEIGHT * like(r => r.title === title) + HABIT_WEIGHT * like(r => r.kind === change.kind)
    if (to && change.kind !== 'shorten') {
      const moved = (r: ChangeRecord) => r.to !== undefined && r.kind !== 'shorten'
      const otherDay = to.date !== change.from.date
      points += HABIT_WEIGHT * like(r => moved(r) && partOfDay(r.to!.startTime) === partOfDay(to.startTime))
      points += HABIT_WEIGHT * like(r => moved(r) && (r.to!.date !== r.from.date) === otherDay)
    }
    return points
  }
}
