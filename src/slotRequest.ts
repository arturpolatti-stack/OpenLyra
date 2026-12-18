/**
 * Opt-in: turn a sentence the person typed ("what if I move it to Thursday afternoon, 2 to 3?")
 * into the `Slot`s `whatIf` / `compareSlots` judge. The model only reads the sentence; it
 * never sees the calendar and never decides anything. The verdict stays with the rules.
 *
 * What leaves the device: the sentence and today's date, nothing else, and only when the
 * person submits it and agreed that an AI model reads their text (`useModelNormalization`).
 * The answer is untrusted: only dates and times survive validation (no title, no attendees),
 * so a malformed or hostile answer yields no slots, never a wrong one.
 */

import { buildHeaders, fetchWithTimeout } from './network'
import { getConfig } from './lyraConfig'
import type { Slot } from './whatIf'

export const MAX_REQUEST_LENGTH = 300
export const MAX_REQUEST_SLOTS = 5
/** How far ahead a slot may be, in days. */
export const MAX_DAYS_AHEAD = 90
const MAX_SLOT_MIN = 12 * 60
const DAY_MS = 86_400_000

export interface SlotsFromTextOptions {
  backendUrl?: string
  authToken?: string
  /** Local date, YYYY-MM-DD. Defaults to the device's today. */
  today?: string
  /** Overrides the stored `useModelNormalization` consent for this call. */
  useModelNormalization?: boolean
}

/** The slot-parsing endpoint for a backend URL; undefined when there is no URL (the default applies). */
export function slotEndpointFromBackendUrl(backendUrl?: string): string | undefined {
  if (!backendUrl) return undefined
  const trimmed = backendUrl.replace(/\/+$/, '')
  return trimmed.endsWith('/api/parse-slot') ? trimmed : `${trimmed}/api/parse-slot`
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/

const dayNumber = (date: string): number | null =>
  DATE_RE.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    ? Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
    : null

const normTime = (t: unknown): string | null => {
  const m = typeof t === 'string' ? TIME_RE.exec(t) : null
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null
}

const minutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))

function localToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Keeps only well-formed, plausible slots from an untrusted answer: a real date from today up to
 * `MAX_DAYS_AHEAD` days ahead, `HH:MM` times, an end after the start (or, with `endDate`, on the
 * next day), at most 12 hours, at most 5 slots. Everything else, including any other field, is dropped.
 */
export function parseSlotAnswer(data: unknown, today: string): Slot[] {
  const base = dayNumber(today)
  const list = typeof data === 'object' && data !== null ? (data as { slots?: unknown }).slots : null
  if (base === null || !Array.isArray(list)) return []
  const slots: Slot[] = []
  for (const raw of list.slice(0, MAX_REQUEST_SLOTS)) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as Record<string, unknown>
    const day = typeof r.date === 'string' ? dayNumber(r.date) : null
    const start = normTime(r.startTime)
    const end = normTime(r.endTime)
    if (day === null || start === null || end === null) continue
    if (day < base || day > base + MAX_DAYS_AHEAD) continue
    const date = r.date as string
    if (r.endDate !== undefined && r.endDate !== null) {
      // Past midnight: the next day, any end time, still at most 12 hours in all.
      if (typeof r.endDate !== 'string' || dayNumber(r.endDate) !== day + 1) continue
      if (24 * 60 - minutes(start) + minutes(end) > MAX_SLOT_MIN || minutes(end) === 0) continue
      slots.push({ date, endDate: r.endDate, startTime: start, endTime: end })
    } else {
      const length = minutes(end) - minutes(start)
      if (length <= 0 || length > MAX_SLOT_MIN) continue
      slots.push({ date, startTime: start, endTime: end })
    }
  }
  return slots
}

/**
 * Reads the times in a sentence. Resolves to the slots to hand to `compareSlots`, or `[]` when the
 * person has not agreed, the sentence is empty, the call fails or nothing in the answer is plausible
 * (the host then says it did not understand). Never throws.
 */
export async function slotsFromText(text: string, options: SlotsFromTextOptions = {}): Promise<Slot[]> {
  const sentence =
    typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_REQUEST_LENGTH) : ''
  if (sentence === '') return []
  if (!(options.useModelNormalization ?? getConfig().useModelNormalization)) return []
  const today = options.today ?? localToday()
  if (dayNumber(today) === null) return []
  const endpoint = slotEndpointFromBackendUrl(options.backendUrl) ?? '/api/parse-slot'
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: buildHeaders(endpoint, options.authToken),
      body: JSON.stringify({ text: sentence, today }),
    })
    if (!res.ok) return []
    return parseSlotAnswer(await res.json(), today)
  } catch {
    return []
  }
}
