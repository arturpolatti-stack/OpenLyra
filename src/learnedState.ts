/**
 * Everything the engine keeps on the device, in one place.
 *
 * - `LEARNED_KEYS` lists every storage key the engine writes, with what it holds. A test reads the
 *   source and fails if a key is used that is not listed here, so the list cannot drift.
 * - `exportLearnedState()` returns all of it as plain data: the person's copy.
 * - `eraseLearnedState()` removes all of it. The separate `reset…` functions each clear one part;
 *   this clears the lot, including parts that had no reset of their own (the learned immovable
 *   meetings and the history of rule changes).
 * - `migrateStorage()` stamps and, when a stored shape changes in a future version, upgrades what is
 *   on the device. Every reader already validates what it reads, so nothing needed converting for
 *   version 1; the stamp is what lets a later version tell old data from new.
 *
 * Never reads or writes anything outside `lyra_*` keys.
 */

import { getStorage, type KeyValueStore } from './storage'

export const STORAGE_VERSION = 1
export const VERSION_KEY = 'lyra_storage_version'

export const LEARNED_KEYS = {
  lyra_config: 'The person’s switches and settings.',
  lyra_event_corrections: 'Classes the person gave to event titles.',
  lyra_correction_log: 'The log behind the corrections, from which learned words come.',
  lyra_class_question_skipped: 'Titles the person chose not to be asked about.',
  lyra_insight_feedback: '“Was this useful?” answers.',
  lyra_decisions: 'What the person decided about a proposed time.',
  lyra_decision_dismissed: 'Reminders to revisit a rule that the person dismissed.',
  lyra_change_answers: 'What the person answered when a change was proposed.',
  lyra_whatif_rules: 'The person’s own values for the what-if rules.',
  lyra_whatif_rule_changes: 'The history of changes to those rules.',
  lyra_immovable_meetings: 'Meetings learned or confirmed as fixed.',
  lyra_model_classes: 'Answers from a model about titles, cached (only when the person opted in).',
} as const

export type LearnedKey = keyof typeof LEARNED_KEYS

const KEYS = Object.keys(LEARNED_KEYS) as LearnedKey[]

export interface LearnedState {
  version: number
  /** Only keys that hold something. Values are the stored JSON, parsed (or the raw text if it is not JSON). */
  data: Partial<Record<LearnedKey, unknown>>
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

/** A copy of everything the engine has stored, for the person to keep. Reads only; changes nothing. */
export function exportLearnedState(): LearnedState {
  const data: LearnedState['data'] = {}
  try {
    const store = getStorage()
    for (const key of KEYS) {
      const raw = store.getItem(key)
      if (raw !== null) data[key] = parse(raw)
    }
  } catch {
    /* storage unavailable: nothing to export */
  }
  return { version: STORAGE_VERSION, data }
}

/** Removes everything the engine has stored on the device. Nothing outside `lyra_*` engine keys is touched. */
export function eraseLearnedState(): void {
  try {
    const store = getStorage()
    for (const key of [...KEYS, VERSION_KEY]) store.removeItem(key)
  } catch {
    /* storage unavailable: nothing to erase */
  }
}

/** One step upgrades stored data from version `index` to `index + 1`. Steps must be safe to run twice. */
const MIGRATIONS: Array<(store: KeyValueStore) => void> = [
  // 0 → 1: no stored shape needed converting; readers validate. This step only stamps the version.
  () => {},
]

/**
 * Brings stored data up to `STORAGE_VERSION`. Safe to call on every start: it does nothing when
 * the stamp is current, and leaves data written by a newer version alone (never downgrades).
 * Returns the version in place afterwards.
 */
export function migrateStorage(): number {
  try {
    const store = getStorage()
    const stored = Number.parseInt(store.getItem(VERSION_KEY) ?? '0', 10)
    const from = Number.isFinite(stored) && stored >= 0 ? stored : 0
    if (from > STORAGE_VERSION) return from
    for (let v = from; v < STORAGE_VERSION; v++) MIGRATIONS[v](store)
    if (from !== STORAGE_VERSION) store.setItem(VERSION_KEY, String(STORAGE_VERSION))
    return STORAGE_VERSION
  } catch {
    return 0
  }
}
