/**
 * LYRA Engine Configuration
 *
 * Stored via the injectable storage (see storage.ts) under 'lyra_config'.
 * The single user-facing knob is `teamSize`, which maps to the internal
 * attendee threshold used by the immovability engine. Everything else is
 * derived — no raw numeric thresholds are exposed in the UI.
 */

export type TeamSize = 'small' | 'medium' | 'large'

export interface LYRAConfig {
  /**
   * How the user describes their typical meeting environment:
   *   'small'  — solo, pair, or pod (≤5 people).  Threshold: 4
   *   'medium' — growing team (6–20 people).        Threshold: 6
   *   'large'  — org-wide or cross-functional.      Threshold: 8  (default)
   *
   * Used to set the minimum attendee count at which an event is treated
   * as institutionally fixed without any learned history.
   */
  teamSize: TeamSize

  /**
   * Whether to call /api/normalize for model-quality title translation
   * before inference. Disable to use local regex only (faster, offline).
   * Default: true
   */
  useModelNormalization: boolean
}

import { getStorage } from './storage'

const STORAGE_KEY = 'lyra_config'

// Internal threshold mapping — not exposed in config or UI
const ATTENDEE_THRESHOLD: Record<TeamSize, number> = {
  small:  4,
  medium: 6,
  large:  8,
}

// Immovability score threshold is fixed at 0.5 — not user-adjustable
export const IMMOVABILITY_SCORE_THRESHOLD = 0.5

const DEFAULTS: LYRAConfig = {
  teamSize: 'large',
  useModelNormalization: true,
}

/** Keeps only well-typed fields from untrusted stored JSON; everything else falls back to defaults. */
function sanitizeConfig(raw: unknown): LYRAConfig {
  const config = { ...DEFAULTS }
  if (typeof raw !== 'object' || raw === null) return config
  const saved = raw as Record<string, unknown>
  if (typeof saved.teamSize === 'string' && Object.hasOwn(ATTENDEE_THRESHOLD, saved.teamSize)) {
    config.teamSize = saved.teamSize as TeamSize
  }
  if (typeof saved.useModelNormalization === 'boolean') {
    config.useModelNormalization = saved.useModelNormalization
  }
  return config
}

export function getConfig(): LYRAConfig {
  try {
    const raw = getStorage().getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    return sanitizeConfig(JSON.parse(raw))
  } catch {
    return { ...DEFAULTS }
  }
}

/**
 * Returns the attendee count above which a meeting is treated as immovable
 * without any learned history, derived from the user's teamSize setting.
 */
export function getImmovableAttendeeThreshold(): number {
  try { return ATTENDEE_THRESHOLD[getConfig().teamSize] }
  catch { return ATTENDEE_THRESHOLD.large }
}

export function setConfig(patch: Partial<LYRAConfig>): void {
  try {
    const current = getConfig()
    getStorage().setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }))
  } catch { /* silent */ }
}

export function resetConfig(): void {
  try { getStorage().removeItem(STORAGE_KEY) } catch { /* silent */ }
}
