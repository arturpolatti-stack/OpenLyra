/**
 * User corrections to the event classifier ("this is actually a social event").
 *
 * Stored as an ordered list of [key, class] pairs, oldest first, where a key
 * is either an event id or a lowercased title. The list is capped, so the
 * store cannot grow without bound: the oldest corrections are dropped first.
 * The previous format (a flat object) is still read, so nothing is lost.
 */

import { EVENT_CLASSES, type EventClass } from './types'
import { getStorage } from './storage'

const CORRECTIONS_KEY = 'lyra_event_corrections'
const LOG_KEY = 'lyra_correction_log'
export const MAX_CORRECTIONS = 500
const MAX_LOG_ENTRIES = 100

const isEventClass = (v: unknown): v is EventClass =>
  typeof v === 'string' && (EVENT_CLASSES as readonly string[]).includes(v)

/** Corrections by key, in insertion order (oldest first). Stored JSON is untrusted. */
export function loadCorrections(): Map<string, EventClass> {
  const result = new Map<string, EventClass>()
  try {
    const raw = getStorage().getItem(CORRECTIONS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const pairs: unknown[] = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null
        ? Object.entries(parsed) // legacy flat-object format
        : []
    for (const pair of pairs) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && isEventClass(pair[1])) {
        result.set(pair[0], pair[1])
      }
    }
  } catch {
    /* unreadable store: behave as if empty */
  }
  return result
}

export const correctionTitleKey = (title: string): string => title.toLowerCase().trim()

export function saveCorrection(eventId: string, titlePattern: string, correctedClass: EventClass): void {
  try {
    const corrections = loadCorrections()
    for (const key of [eventId, correctionTitleKey(titlePattern)]) {
      corrections.delete(key) // re-insert so the newest correction is the last to be evicted
      corrections.set(key, correctedClass)
    }
    const kept = [...corrections].slice(-MAX_CORRECTIONS)
    getStorage().setItem(CORRECTIONS_KEY, JSON.stringify(kept))

    type LogEntry = { ts: number; eventId: string; title: string; correction: EventClass }
    const parsedLog: unknown = JSON.parse(getStorage().getItem(LOG_KEY) ?? '[]')
    const log: LogEntry[] = Array.isArray(parsedLog) ? (parsedLog as LogEntry[]) : []
    log.push({ ts: Date.now(), eventId, title: titlePattern, correction: correctedClass })
    getStorage().setItem(LOG_KEY, JSON.stringify(log.slice(-MAX_LOG_ENTRIES)))
  } catch {
    /* storage unavailable: the correction is simply not remembered */
  }
}

/** Forgets every correction and the words learned from them. Returns to the built-in classifier. */
export function resetCorrections(): void {
  try {
    getStorage().removeItem(CORRECTIONS_KEY)
    getStorage().removeItem(LOG_KEY)
  } catch {
    /* silent */
  }
}
