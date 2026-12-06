/**
 * LYRA Rules Engine — Realistic Week Model
 * Implements all 11 rules from the product thesis (v4.0)
 *
 * Tiers:
 *   non-negotiable — almost always true (overlap, impossible transition, no recovery, meeting saturation)
 *   usually-true   — strong signals, contextual
 *   contextual     — valuable after learning (not in v1 scope)
 */

import { preScanWeek, preScanWeekAsync } from './calendarPreScan'
import { getConfig } from './lyraConfig'
import { sanitizeEvents } from './sanitizeEvents'
import { runAnalysis } from './pending'
import { EN_COPY, type Copy } from './copy'
import type { CalendarEvent, WeekAnalysis } from './types'

export type * from './types'
export { EN_COPY, PT_BR_COPY, type Copy } from './copy'

export interface AnalyzeOptions {
  /** Wording catalog for headlines and fixes. Defaults to English. */
  copy?: Copy
}

/**
 * Synchronous entry point — uses local regex normalization.
 * Safe for tests, SSR, and offline scenarios.
 */
export function analyzeWeek(input: CalendarEvent[], options: AnalyzeOptions = {}): WeekAnalysis {
  const rawEvents = sanitizeEvents(input)
  const preScan = preScanWeek(rawEvents)
  return runAnalysis(rawEvents, preScan, options.copy ?? EN_COPY)
}

function normalizeEndpointFromBackendUrl(backendUrl?: string): string | undefined {
  if (!backendUrl) return undefined
  const trimmed = backendUrl.replace(/\/+$/, '')
  if (trimmed.endsWith('/api/normalize')) return trimmed
  return `${trimmed}/api/normalize`
}

/**
 * Async entry point — unless `useModelNormalization` is off, calls /api/normalize for model-quality translation,
 * falls back to local regex if unavailable. Use this in the production app.
 */
export async function analyzeWeekAsync(
  input: CalendarEvent[],
  options: AnalyzeOptions & {
    backendUrl?: string
    authToken?: string
    useModelNormalization?: boolean
  } = {},
): Promise<WeekAnalysis> {
  const rawEvents = sanitizeEvents(input)

  // Titles only leave the device when the user has opted in (default: on, see lyraConfig).
  const useModel = options.useModelNormalization ?? getConfig().useModelNormalization
  const preScan = useModel
    ? await preScanWeekAsync(
        rawEvents,
        normalizeEndpointFromBackendUrl(options.backendUrl),
        options.authToken,
      )
    : preScanWeek(rawEvents)
  return runAnalysis(rawEvents, preScan, options.copy ?? EN_COPY)
}
