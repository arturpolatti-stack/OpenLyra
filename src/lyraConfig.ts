/**
 * Lyra engine configuration
 *
 * Stored via the injectable storage (see storage.ts) under 'lyra_config'.
 * The single user-facing knob is `teamSize`, which maps to the internal
 * attendee threshold used by the immovability engine. Everything else is
 * derived — no raw numeric thresholds are exposed in the UI.
 */

export type TeamSize = 'small' | 'medium' | 'large'

export interface LyraConfig {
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
   * Whether `analyzeWeekAsync` may send event titles to the normalisation
   * endpoint (/api/normalize) for model-quality translation before inference.
   * Titles are personal data, so this is opt-in: until the person agrees, the
   * local regex normalisation is used and nothing leaves the device.
   * Default: false
   */
  useModelNormalization: boolean

  /**
   * Whether the person agreed to upload their learned meeting patterns
   * (title patterns and attendee counts) to the backend so they follow them
   * across devices. Off until the host asks and the person says yes;
   * `syncImmovabilityToBackend` does nothing while it is off.
   * Default: false
   */
  syncConsent: boolean

  /**
   * Whether the model may also say what kind of event a title is, for titles the built-in
   * classifier leaves blank (`POST /api/classify`). It needs `useModelNormalization` too: what
   * leaves the device is the title, the number of people invited, the length, the start hour and
   * a yes/no for a video link, nothing else. Answers only fill blanks, as assumptions.
   * Default: false
   */
  classifyWithModel: boolean
}

import { getStorage } from './storage'

const STORAGE_KEY = 'lyra_config'

// Internal threshold mapping — not exposed in config or UI
const ATTENDEE_THRESHOLD: Record<TeamSize, number> = {
  small: 4,
  medium: 6,
  large: 8,
}

const DEFAULTS: LyraConfig = {
  teamSize: 'large',
  useModelNormalization: false,
  syncConsent: false,
  classifyWithModel: false,
}

/** Keeps only well-typed fields from untrusted stored JSON; everything else falls back to defaults. */
function sanitizeConfig(raw: unknown): LyraConfig {
  const config = { ...DEFAULTS }
  if (typeof raw !== 'object' || raw === null) return config
  const saved = raw as Record<string, unknown>
  if (typeof saved.teamSize === 'string' && Object.hasOwn(ATTENDEE_THRESHOLD, saved.teamSize)) {
    config.teamSize = saved.teamSize as TeamSize
  }
  if (typeof saved.useModelNormalization === 'boolean') {
    config.useModelNormalization = saved.useModelNormalization
  }
  config.classifyWithModel = saved.classifyWithModel === true
  // Only a literal `true` counts: anything else, including a corrupt value, means no consent.
  config.syncConsent = saved.syncConsent === true
  return config
}

export function getConfig(): LyraConfig {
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
  return ATTENDEE_THRESHOLD[getConfig().teamSize]
}

export function setConfig(patch: Partial<LyraConfig>): void {
  try {
    const current = getConfig()
    getStorage().setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }))
  } catch {
    /* silent */
  }
}

export function resetConfig(): void {
  try {
    getStorage().removeItem(STORAGE_KEY)
  } catch {
    /* silent */
  }
}
