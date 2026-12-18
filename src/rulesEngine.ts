/**
 * Lyra rules engine — Realistic Week Model
 * Implements all 11 rules from the product thesis (v4.0)
 *
 * Tiers:
 *   non-negotiable — almost always true (overlap, impossible transition, no recovery, meeting saturation)
 *   usually-true   — strong signals, contextual
 *   contextual     — valuable after learning (not in v1 scope)
 */

import { askModelClasses, withReadTitles } from './modelClassify'
import { normalizeEndpointFromBackendUrl, preScanWeek, preScanWeekAsync } from './calendarPreScan'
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

/**
 * Async entry point. When the person has opted in (`useModelNormalization`, off by
 * default), calls /api/normalize for model-quality title translation and falls back
 * to the local regex if the endpoint is unavailable. Without the opt-in it behaves
 * like `analyzeWeek` and nothing leaves the device.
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

  // Titles only leave the device when the user has opted in (default: off, see lyraConfig).
  const useModel = options.useModelNormalization ?? getConfig().useModelNormalization
  const preScan = useModel
    ? await preScanWeekAsync(
        rawEvents,
        normalizeEndpointFromBackendUrl(options.backendUrl),
        options.authToken,
      )
    : preScanWeek(rawEvents)
  // Opt-in too: the model reads titles nothing on the device classifies (needs `classifyWithModel`).
  if (useModel)
    await askModelClasses(withReadTitles(rawEvents, preScan), { ...options, useModelNormalization: true })
  return runAnalysis(rawEvents, preScan, options.copy ?? EN_COPY)
}
