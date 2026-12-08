/**
 * Lyra meeting immovability
 * Tracks which meetings cannot realistically be rescheduled.
 *
 * A meeting is immovable when: it has too many attendees, matches a known
 * fixed-event pattern (all hands, board, etc.), or the user explicitly
 * confirmed it. The score increases each time a pattern is observed,
 * so the engine learns from the calendar over time.
 *
 * Storage: localStorage under 'lyra_immovable_meetings' (max 200 records).
 * Pattern: same conventions as lyra_event_corrections / lyra_correction_log.
 */

import type { CalendarEvent } from './types'
import { HARDCODED_IMMOVABLE_PATTERNS } from './keywords'
import { getStorage } from './storage'
import { buildHeaders, fetchWithTimeout } from './network'
import { getConfig, getImmovableAttendeeThreshold } from './lyraConfig'
import { THRESHOLDS } from './thresholds'
import { hasKeyword } from './textMatch'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ImmovabilityRecord {
  titlePattern: string // stable lowercase key derived from title
  firstSeen: string // YYYY-MM-DD
  lastSeen: string
  seenCount: number
  attendeeHighWaterMark: number // most attendees ever seen on this pattern
  confirmedByUser: boolean
  score: number // 0–1; >= 0.5 = immovable
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'lyra_immovable_meetings'
const MAX_RECORDS = 200

// Default attendee threshold — overridden at runtime by lyraConfig
const IMM = THRESHOLDS.immovability

// Re-exported for hosts and tests; the values live in thresholds.ts.
export const ORGANIZER_SCORE_CAP = IMM.organizerScoreCap
export const EXTERNAL_ATTENDEE_IMMOVABILITY_BONUS = IMM.externalAttendeeBonus

// ─── Helpers ──────────────────────────────────────────────────────────────────

function patternKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchesHardcoded(key: string): boolean {
  return hasKeyword(key, HARDCODED_IMMOVABLE_PATTERNS)
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function isImmovabilityRecord(v: unknown): v is ImmovabilityRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return (
    typeof r.titlePattern === 'string' &&
    typeof r.firstSeen === 'string' &&
    typeof r.lastSeen === 'string' &&
    isFiniteNumber(r.seenCount) &&
    isFiniteNumber(r.attendeeHighWaterMark) &&
    typeof r.confirmedByUser === 'boolean' &&
    isFiniteNumber(r.score)
  )
}

/** Stored JSON is untrusted: malformed entries are discarded, never trusted via a cast. */
function loadRecords(): ImmovabilityRecord[] {
  try {
    const raw = getStorage().getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isImmovabilityRecord) : []
  } catch {
    return []
  }
}

function saveRecords(records: ImmovabilityRecord[]): void {
  try {
    // Keep newest MAX_RECORDS entries (sorted by lastSeen desc)
    const sorted = [...records].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))
    getStorage().setItem(STORAGE_KEY, JSON.stringify(sorted.slice(0, MAX_RECORDS)))
  } catch {
    /* silent */
  }
}

/** Score of the first tier whose minimum is reached (tiers are sorted high to low). */
function tierScore(value: number, tiers: ReadonlyArray<{ min: number; score: number }>): number {
  return tiers.find(t => value >= t.min)?.score ?? 0
}

function computeScore(record: ImmovabilityRecord): number {
  if (record.confirmedByUser) return 1.0

  let score = 0
  if (matchesHardcoded(record.titlePattern)) score += IMM.hardcodedPatternScore
  score += tierScore(record.attendeeHighWaterMark, IMM.attendeeTiers)
  // Recurrence bonus — the more times we've seen it, the more certain we are
  score += tierScore(record.seenCount, IMM.recurrenceTiers)

  return Math.min(score, 1.0)
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Record a sighting of each event in today's list.
 * Call once per analyzeWeek run before running the rules.
 */
export function recordSightings(events: CalendarEvent[], today: string): void {
  if (events.length === 0) return

  const records = loadRecords()
  const byKey = new Map(records.map(r => [r.titlePattern, r]))

  for (const event of events) {
    if (event.isAllDay) continue
    const key = patternKey(event.title)
    if (!key) continue

    const attendeeCount = event.attendees?.length ?? 0
    const existing = byKey.get(key)

    if (existing) {
      if (existing.lastSeen === today) continue // dedup: one sighting per day per pattern
      existing.lastSeen = today
      existing.seenCount += 1
      existing.attendeeHighWaterMark = Math.max(existing.attendeeHighWaterMark, attendeeCount)
      existing.score = computeScore(existing)
    } else {
      const record: ImmovabilityRecord = {
        titlePattern: key,
        firstSeen: today,
        lastSeen: today,
        seenCount: 1,
        attendeeHighWaterMark: attendeeCount,
        confirmedByUser: false,
        score: 0,
      }
      record.score = computeScore(record)
      byKey.set(key, record)
    }
  }

  saveRecords([...byKey.values()])
}

// ─── Structural immovability assessment ──────────────────────────────────────

export interface ImmovabilityAssessment {
  score: number // 0–1; >= THRESHOLDS.immovability.scoreThreshold = immovable
  isImmovable: boolean
  isEscapable: boolean // the user is an optional attendee — they can skip even an immovable event
}

/**
 * Live attendee count: prefer attendeeDetails (excluding declined attendees)
 * when the structural field is present; fall back to the legacy attendees list.
 */
function liveAttendeeCount(event: CalendarEvent): number {
  if (event.attendeeDetails) {
    return event.attendeeDetails.filter(a => a.responseStatus !== 'declined').length
  }
  return event.attendees?.length ?? 0
}

export interface ImmovabilityAssessor {
  assess(event: CalendarEvent): ImmovabilityAssessment
  isImmovable(event: CalendarEvent): boolean
}

/**
 * Builds an assessor that reads the learned records and the configured
 * attendee threshold once, so assessing many events does not re-parse
 * storage for each of them.
 *
 * It combines learned/soft signals with structural facts from the calendar
 * provider. Structural facts dominate inference:
 *
 *   - confirmedByUser → 1.0, always (wins over everything)
 *   - isOrganizer     → score capped at ORGANIZER_SCORE_CAP (the user controls it)
 *   - external non-declined attendees → +EXTERNAL_ATTENDEE_IMMOVABILITY_BONUS
 *   - isOptional      → isEscapable: a distinct dimension, not blended into score
 *                       (an all-hands is immovable AND skippable)
 *
 * Every structural adjustment is gated on the field being present, so events
 * without structural data score from learned signals alone.
 */
export function createImmovabilityAssessor(): ImmovabilityAssessor {
  const records = new Map(loadRecords().map(r => [r.titlePattern, r]))
  const attendeeThreshold = getImmovableAttendeeThreshold()

  function assess(event: CalendarEvent): ImmovabilityAssessment {
    const isEscapable = event.isOptional === true

    if (event.isAllDay) return { score: 0, isImmovable: false, isEscapable }

    const key = patternKey(event.title)
    const record = records.get(key)

    // User confirmation always wins — even over the organizer cap.
    if (record?.confirmedByUser) return { score: 1.0, isImmovable: true, isEscapable }

    let score: number
    if (liveAttendeeCount(event) >= attendeeThreshold) score = 1.0
    else if (matchesHardcoded(key)) score = 1.0
    else score = record?.score ?? 0

    // Structural adjustments — each gated on the field being present.
    if (event.attendeeDetails?.some(a => a.isExternal && a.responseStatus !== 'declined')) {
      score = Math.min(score + EXTERNAL_ATTENDEE_IMMOVABILITY_BONUS, 1.0)
    }
    if (event.isOrganizer === true) {
      score = Math.min(score, ORGANIZER_SCORE_CAP)
    }

    return { score, isImmovable: score >= IMM.scoreThreshold, isEscapable }
  }

  return { assess, isImmovable: event => assess(event).isImmovable }
}

/** One-off assessment. Prefer `createImmovabilityAssessor` when assessing many events. */
export function assessImmovability(event: CalendarEvent): ImmovabilityAssessment {
  return createImmovabilityAssessor().assess(event)
}

/** Returns true when a single event should be treated as immovable. */
export function isImmovable(event: CalendarEvent): boolean {
  return assessImmovability(event).isImmovable
}

/**
 * User explicitly marks a title pattern as immovable (score = 1.0).
 * Creates a record if none exists yet.
 */
export function confirmImmovable(titlePattern: string, today: string): void {
  const records = loadRecords()
  const key = patternKey(titlePattern)
  const existing = records.find(r => r.titlePattern === key)

  if (existing) {
    existing.confirmedByUser = true
    existing.score = 1.0
  } else {
    records.push({
      titlePattern: key,
      firstSeen: today,
      lastSeen: today,
      seenCount: 1,
      attendeeHighWaterMark: 0,
      confirmedByUser: true,
      score: 1.0,
    })
  }

  saveRecords(records)
}

/**
 * Returns all records that currently score as immovable, highest score first.
 * Used by the UI to render the immovable meetings list.
 */
export function getImmovableList(): ImmovabilityRecord[] {
  return loadRecords()
    .filter(r => r.score >= IMM.scoreThreshold || r.confirmedByUser)
    .sort((a, b) => b.score - a.score || b.seenCount - a.seenCount)
}

function immovableEndpointFromBackendUrl(backendUrl: string): string {
  const trimmed = backendUrl.replace(/\/+$/, '')
  if (trimmed.endsWith('/api/immovable-patterns')) return trimmed
  return `${trimmed}/api/immovable-patterns`
}

/**
 * Syncs local sightings to the backend so patterns persist across devices.
 * Fire-and-forget: never blocks the engine or the UI.
 * Call once after recordSightings completes.
 *
 * Calendar titles are personal data, so this is opt-in: nothing is sent
 * unless the person agreed (`setConfig({ syncConsent: true })`). The consent
 * is read from storage on every call, so withdrawing it takes effect at once.
 * Returns whether a request was started.
 */
export function syncImmovabilityToBackend(
  events: CalendarEvent[],
  today: string,
  backendUrl = '/api/immovable-patterns',
  authToken?: string,
): boolean {
  if (!getConfig().syncConsent) return false

  const sightings = events
    .filter(e => !e.isAllDay && e.title)
    .map(e => ({
      titlePattern: patternKey(e.title),
      attendeeCount: e.attendees?.length ?? 0,
      today,
    }))

  if (sightings.length === 0) return false

  const endpoint = immovableEndpointFromBackendUrl(backendUrl)

  fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: buildHeaders(endpoint, authToken),
    body: JSON.stringify({ sightings }),
  }).catch(() => {
    /* network failures are silent — local storage is the source of truth */
  })
  return true
}

// ─── Reading back and deleting (backend side is a proposal, see docs) ─────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_PATTERN_LENGTH = 200
const MAX_COUNT = 100_000

const isDate = (v: string): boolean => DATE_RE.test(v)
const clampCount = (n: number): number => Math.min(Math.max(Math.trunc(n), 0), MAX_COUNT)

/** Folds one record from the backend into the local list. The remote score is never trusted. */
function mergeRemote(local: Map<string, ImmovabilityRecord>, remote: ImmovabilityRecord): boolean {
  const key = patternKey(remote.titlePattern)
  if (!key || key.length > MAX_PATTERN_LENGTH) return false
  if (!isDate(remote.firstSeen) || !isDate(remote.lastSeen)) return false

  const mine = local.get(key)
  const merged: ImmovabilityRecord = {
    titlePattern: key,
    firstSeen: mine && mine.firstSeen < remote.firstSeen ? mine.firstSeen : remote.firstSeen,
    lastSeen: mine && mine.lastSeen > remote.lastSeen ? mine.lastSeen : remote.lastSeen,
    seenCount: Math.max(mine?.seenCount ?? 0, clampCount(remote.seenCount)),
    attendeeHighWaterMark: Math.max(
      mine?.attendeeHighWaterMark ?? 0,
      clampCount(remote.attendeeHighWaterMark),
    ),
    // A confirmation made on either device sticks.
    confirmedByUser: (mine?.confirmedByUser ?? false) || remote.confirmedByUser,
    score: 0,
  }
  merged.score = computeScore(merged)
  local.set(key, merged)
  return true
}

/**
 * Pulls the person's learned patterns from the backend and merges them into
 * local storage, so a second device starts with what the first one learned.
 *
 * Same consent as the upload: nothing is requested unless `syncConsent` is on.
 * Records are validated, titles re-normalised and scores recomputed locally;
 * a malformed or oversized response changes nothing. Returns the number of
 * records merged (0 on no consent, any failure, or an empty answer).
 */
export async function pullImmovabilityFromBackend(
  backendUrl = '/api/immovable-patterns',
  authToken?: string,
): Promise<number> {
  if (!getConfig().syncConsent) return 0

  const endpoint = immovableEndpointFromBackendUrl(backendUrl)
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: buildHeaders(endpoint, authToken),
    })
    if (!res.ok) return 0
    const data: unknown = await res.json()
    const list =
      typeof data === 'object' && data !== null ? (data as { records?: unknown }).records : undefined
    if (!Array.isArray(list)) return 0

    const incoming = list.slice(0, MAX_RECORDS).filter(isImmovabilityRecord)
    const local = new Map(loadRecords().map(r => [r.titlePattern, r]))
    const merged = incoming.filter(r => mergeRemote(local, r)).length
    if (merged > 0) saveRecords([...local.values()])
    return merged
  } catch {
    return 0 // network error, timeout or bad JSON: local storage stays the source of truth
  }
}

/**
 * Asks the backend to erase everything it stores for this person
 * (`DELETE /api/immovable-patterns`). Deliberately not behind `syncConsent`:
 * withdrawing consent must never block deletion. Local records are untouched.
 * Resolves to true only if the backend answered with a 2xx status.
 */
export async function deleteImmovabilityDataFromBackend(
  backendUrl = '/api/immovable-patterns',
  authToken?: string,
): Promise<boolean> {
  const endpoint = immovableEndpointFromBackendUrl(backendUrl)
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'DELETE',
      headers: buildHeaders(endpoint, authToken),
    })
    return res.ok
  } catch {
    return false
  }
}
