/**
 * What the model said about titles the built-in classifier left blank (opt-in, see
 * `modelClassify.ts`). A per-title cache on the device: each title is asked about once.
 *
 * It is a guess, never a correction. `classifyEvent` reads it last, only for an event nothing
 * else classified, and reports it as a medium-confidence assumption. It is read only while
 * both the normalisation consent and `classifyWithModel` are on, so switching either off
 * silences it at once. `null` is stored too ("the model was not sure"), so an unsure title
 * is not asked again.
 */

import { EVENT_CLASSES, type EventClass } from './types'
import { getStorage } from './storage'
import { getConfig } from './lyraConfig'
import { correctionTitleKey } from './corrections'

const KEY = 'lyra_model_classes'
export const MAX_MODEL_CLASSES = 500

const isEventClass = (v: unknown): v is EventClass =>
  typeof v === 'string' && (EVENT_CLASSES as readonly string[]).includes(v)

/** True when the person agreed that an AI model reads titles AND turned model classification on. */
export const modelClassificationOn = (override?: boolean): boolean => {
  const config = getConfig()
  return (override ?? config.useModelNormalization) && config.classifyWithModel
}

const readAll = (): Map<string, EventClass | null> => {
  const result = new Map<string, EventClass | null>()
  try {
    const raw = getStorage().getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return result
    for (const pair of parsed) {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string') continue
      if (pair[1] === null || isEventClass(pair[1])) result.set(pair[0], pair[1])
    }
  } catch {
    /* unreadable store: behave as if empty */
  }
  return result
}

/** Answers by title key; empty while the feature or the consent is off. */
export function loadModelClasses(): Map<string, EventClass | null> {
  return modelClassificationOn() ? readAll() : new Map()
}

/** Stores answers (oldest dropped first past the cap). `null` records an unsure answer. */
export function saveModelClasses(answers: ReadonlyMap<string, EventClass | null>): void {
  try {
    const all = readAll()
    for (const [title, cls] of answers) {
      const key = correctionTitleKey(title)
      all.delete(key)
      all.set(key, cls)
    }
    getStorage().setItem(KEY, JSON.stringify([...all].slice(-MAX_MODEL_CLASSES)))
  } catch {
    /* silent */
  }
}

/** Forgets everything the model said. Corrections are untouched. */
export function resetModelClasses(): void {
  try {
    getStorage().removeItem(KEY)
  } catch {
    /* silent */
  }
}

/** Title keys already answered (including unsure), whatever the feature switches say. */
export const answeredModelTitles = (): ReadonlySet<string> => new Set(readAll().keys())
