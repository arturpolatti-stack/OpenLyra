/**
 * Public API of the Lyra engine. Hosts import from here only; every other
 * module is an implementation detail and may change without notice.
 */

// Analysis
export { analyzeWeek, analyzeWeekAsync, type AnalyzeOptions } from './rulesEngine'
export type * from './types'

// Wording (i18n)
export { EN_COPY, PT_BR_COPY, type Copy, type FlagCopy } from './copy'

// Storage the engine learns into
export { setStorage, createMemoryStorage, type KeyValueStore } from './storage'

// Configuration
export { getConfig, setConfig, resetConfig, type LyraConfig, type TeamSize } from './lyraConfig'

// Immovable meetings
export {
  confirmImmovable,
  getImmovableList,
  syncImmovabilityToBackend,
  pullImmovabilityFromBackend,
  deleteImmovabilityDataFromBackend,
  type ImmovabilityRecord,
} from './meetingImmovability'

// Calibration to the person
export { recordInsightFeedback, getQuietedRules, resetCalibration, type InsightVerdict } from './calibration'

// Per-event features
export { classifyEvent, saveCorrection } from './eventInference'
export { resetCorrections } from './corrections'
export { getSuggestion, getInvitePrompt, type EventSuggestion, type InvitePrompt } from './suggestions'
