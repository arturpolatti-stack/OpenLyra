/**
 * LYRA Calendar Pre-Scan
 * Runs before inference or rule evaluation. First thing the engine sees.
 *
 * Responsibilities:
 *   1. Detect which languages appear in event titles across the week
 *   2. Count attendees per event and unique attendees across the week
 *   3. Produce a normalized (English) title for each event so the engine
 *      works with consistent vocabulary regardless of input language
 */

import type { CalendarEvent, Language } from './types'
import { LANG_SIGNALS, NORMALIZE_MAP } from './keywords'
import { buildHeaders, fetchWithTimeout, parseNormalizedTitles } from './network'

// tinyld: lightweight statistical language detector used as fallback
// when keyword matching returns 'unknown'. Handles short strings well.
// Static import so detection is available from the first call (a dynamic
// import would race with early synchronous calls).
import { detect as tinyldDetect } from 'tinyld'

// ─── Types ────────────────────────────────────────────────────────────────────

export type { Language }

export interface EventPreScan {
  eventId: string
  attendeeCount: number
  detectedLanguages: Language[]
  normalizedTitle: string   // engine-facing; original title unchanged in the event
}

export interface WeekPreScan {
  totalEvents: number
  uniqueAttendees: number
  allLanguages: Language[]      // all languages detected across the week
  dominantLanguage: Language    // most frequent
  events: EventPreScan[]
}

// ─── Core functions ───────────────────────────────────────────────────────────

const SUPPORTED_LANGUAGES = new Set<Language>(['en', 'pt', 'es', 'fr', 'de', 'it'])

function detectLanguages(title: string): Language[] {
  const lower = title.toLowerCase()
  const found: Language[] = []

  for (const [lang, signals] of Object.entries(LANG_SIGNALS) as Array<[Language, string[]]>) {
    if (signals.some(s => lower.includes(s))) found.push(lang)
  }

  if (found.length > 0) return [...new Set(found)]

  // Fallback: tinyld statistical detection for titles with no keyword signals
  if (title.length >= 4) {
    const detected = tinyldDetect(title)
    if (SUPPORTED_LANGUAGES.has(detected as Language)) {
      return [detected as Language]
    }
  }

  return ['unknown']
}

function normalizeTitle(title: string): string {
  let result = title
  for (const [pattern, replacement] of NORMALIZE_MAP) {
    result = result.replace(pattern, replacement)
  }
  return result
}

// ─── Entry points ─────────────────────────────────────────────────────────────

/**
 * Synchronous pre-scan using the local regex fallback.
 * Used when a model call is not available (tests, offline, SSR).
 */
export function preScanWeek(events: CalendarEvent[]): WeekPreScan {
  const scanned: EventPreScan[] = events.map(e => ({
    eventId: e.id,
    attendeeCount: e.attendees?.length ?? 0,
    detectedLanguages: detectLanguages(e.title),
    normalizedTitle: normalizeTitle(e.title),
  }))

  const uniqueAttendees = new Set(events.flatMap(e => e.attendees ?? [])).size

  // Tally language frequencies
  const langCounts = new Map<Language, number>()
  for (const { detectedLanguages } of scanned) {
    for (const l of detectedLanguages) {
      langCounts.set(l, (langCounts.get(l) ?? 0) + 1)
    }
  }

  const allLanguages = ([...langCounts.keys()] as Language[]).filter(l => l !== 'unknown')
  const dominantLanguage: Language =
    ([...langCounts.entries()] as Array<[Language, number]>)
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'

  return {
    totalEvents: events.length,
    uniqueAttendees,
    allLanguages: allLanguages.length > 0 ? allLanguages : ['unknown'],
    dominantLanguage,
    events: scanned,
  }
}

function buildWeekPreScan(events: CalendarEvent[], normalizedTitles: string[]): WeekPreScan {
  const scanned: EventPreScan[] = events.map((e, i) => ({
    eventId: e.id,
    attendeeCount: e.attendees?.length ?? 0,
    detectedLanguages: detectLanguages(e.title),
    normalizedTitle: normalizedTitles[i] ?? normalizeTitle(e.title),
  }))

  const uniqueAttendees = new Set(events.flatMap(e => e.attendees ?? [])).size

  const langCounts = new Map<Language, number>()
  for (const { detectedLanguages } of scanned) {
    for (const l of detectedLanguages) {
      langCounts.set(l, (langCounts.get(l) ?? 0) + 1)
    }
  }

  const allLanguages = ([...langCounts.keys()] as Language[]).filter(l => l !== 'unknown')
  const dominantLanguage: Language =
    ([...langCounts.entries()] as Array<[Language, number]>)
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'

  return {
    totalEvents: events.length,
    uniqueAttendees,
    allLanguages: allLanguages.length > 0 ? allLanguages : ['unknown'],
    dominantLanguage,
    events: scanned,
  }
}

/**
 * Async pre-scan: calls /api/normalize for model-quality translation,
 * falls back to local regex if the endpoint is unavailable.
 */
export async function preScanWeekAsync(
  events: CalendarEvent[],
  backendUrl = '/api/normalize',
  authToken?: string,
): Promise<WeekPreScan> {
  const titles = events.map(e => e.title)

  try {
    const res = await fetchWithTimeout(backendUrl, {
      method: 'POST',
      headers: buildHeaders(backendUrl, authToken),
      body: JSON.stringify({ titles }),
    })

    if (res.ok) {
      const normalized = parseNormalizedTitles(await res.json(), titles.length)
      if (normalized) return buildWeekPreScan(events, normalized)
    }
  } catch { /* network error, timeout or bad JSON — fall through to local fallback */ }

  // Fallback: regex-based normalization
  return buildWeekPreScan(events, titles.map(normalizeTitle))
}
