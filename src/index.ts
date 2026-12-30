/**
 * Public API of the Lyra engine. Hosts import from here only; every other
 * module is an implementation detail and may change without notice.
 */

// Analysis
export { analyzeWeek, analyzeWeekAsync, type AnalyzeOptions } from './rulesEngine'
export type * from './types'

// Wording (i18n)
export { flagHeadline } from './insights'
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

// Opt-in: a sentence the person typed becomes the times `compareSlots` judges (the model only reads it)
export { slotsFromText } from './slotRequest'

// Opt-in: a model fills the kind of event the classifier left blank (assumption; never a correction)
export { askModelClasses } from './modelClassify'
export { resetModelClasses } from './modelClassStore'

// "What kind of event is this?": Lyra asks about the events it cannot classify; only the person answers
export {
  classQuestions,
  classQuestionsAsync,
  answerClassQuestion,
  skipClassQuestion,
  resetSkippedClassQuestions,
  describeClassQuestion,
  DEFAULT_MAX_QUESTIONS,
  type ClassQuestion,
  type ClassQuestionOptions,
  type ClassQuestionsAsyncOptions,
  type ClassQuestionText,
} from './classQuestions'
export type { ClassQuestionsCopy } from './copy'
export { getSuggestion, getInvitePrompt, type EventSuggestion, type InvitePrompt } from './suggestions'

// "What happens to the day if a meeting goes here?" (read-only; never books or moves anything)
export {
  whatIf,
  focusWindow,
  compareSlots,
  DEFAULT_WHAT_IF_RULES,
  type Slot,
  type Impact,
  type Comparison,
  type WhatIfRules,
  type WhatIfOptions,
  type RuleResult,
  type Overlap,
  type FocusWindow,
} from './whatIf'
export {
  eraseLearnedState,
  exportLearnedState,
  migrateStorage,
  LEARNED_KEYS,
  STORAGE_VERSION,
  type LearnedKey,
  type LearnedState,
} from './learnedState'
export {
  suggestMoves,
  suggestPlan,
  DEFAULT_MOVES,
  DEFAULT_PLAN_MOVES,
  type MovePlan,
  type MoveSuggestion,
  type PlanStep,
  type SuggestMovesOptions,
  type SuggestPlanOptions,
} from './suggestMoves'
// "What should I do about it?" (read-only: it proposes, the person decides)
export {
  decide,
  type Change,
  type ChangeKind,
  type ChangeSlot,
  type DecideOptions,
  type Held,
  type Measure,
  type MeasureName,
  type Option as DecisionOption,
  type Decision as WeekDecision,
  type Reason as DecisionReason,
} from './decide'
// "What would put this week right?": all of its alerts together, in as few changes as are worth making
export { planWeek, type LeftAlert, type PlanWeekOptions, type WeekPlan, type WeekPlanStep } from './planWeek'
// "What keeps going wrong?": the same alert week after week, and the one change to a repeating event that would have ended it
export {
  recurringProblems,
  type RecurringProblem,
  type RecurringProblemsOptions,
  type Series,
  type SeriesFix,
  type SeriesSlot,
} from './recurring'
// "What should I answer?": an invite nobody has answered yet, weighed against the week
export {
  decideInvite,
  type DecideInviteOptions,
  type InviteAnswer,
  type InviteDecision,
  type InviteReason,
} from './decideInvite'
export {
  recordChangeAnswer,
  getChangeAnswers,
  resetChangeAnswers,
  CHANGE_MEMORY_DAYS,
  type ChangeAnswer,
  type ChangeRecord,
} from './changeMemory'
export { suggestSlots, DEFAULT_SUGGESTIONS, type SuggestRequest } from './suggestSlots'
export {
  toShareable,
  toShareableSlot,
  type ShareableComparison,
  type ShareableSlot,
  type ShareableStatus,
} from './whatIfShare'
export { describeImpact, describeComparison, type ImpactText, type ComparisonText } from './whatIfText'
export type { WhatIfCopy } from './copy'

// What the person decided about proposed times: on the device, correctable, never an authorisation to act
export {
  recordDecision,
  getDecisions,
  correctDecision,
  forgetDecision,
  resetDecisions,
  exceptionFor,
  rulesToRevisit,
  dismissRevisit,
  EXCEPTIONS_BEFORE_ASKING,
  REVISIT_WINDOW_DAYS,
  type Decision,
  type DecisionChoice,
} from './decisions'

// The person's own rules, and the question "does this rule still hold?" (Lyra proposes; only the person answers)
export {
  getPersonRuleOverrides,
  setPersonRules,
  resetPersonRules,
  getRuleChanges,
  type RuleChange,
} from './personRules'
export {
  exportRulesFile,
  importRulesFile,
  parseRulesFile,
  RULES_FILE_FORMAT,
  RULES_FILE_SCHEMA,
  RULES_FILE_VERSION,
  type RulesFile,
  type RulesFileProblem,
  type RulesFileResult,
} from './rulesFile'
export { proposeRelaxation, answerRevisit, type Relaxation, type RevisitAnswer } from './ruleRevisit'

/** The dentist, the school run: a host that proposes moving an event should leave these where they are. */
export { isPersonalCommitment } from './eventPredicates'
