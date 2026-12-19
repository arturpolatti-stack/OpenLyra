import { describe, it, expect } from 'vitest'
import * as api from './index'

describe('public API', () => {
  it('exposes exactly the supported runtime surface', () => {
    expect(Object.keys(api).sort()).toEqual([
      'DEFAULT_MAX_QUESTIONS',
      'DEFAULT_SUGGESTIONS',
      'DEFAULT_WHAT_IF_RULES',
      'EN_COPY',
      'EXCEPTIONS_BEFORE_ASKING',
      'PT_BR_COPY',
      'REVISIT_WINDOW_DAYS',
      'analyzeWeek',
      'analyzeWeekAsync',
      'answerClassQuestion',
      'answerRevisit',
      'askModelClasses',
      'classQuestions',
      'classQuestionsAsync',
      'classifyEvent',
      'compareSlots',
      'confirmImmovable',
      'correctDecision',
      'createMemoryStorage',
      'deleteImmovabilityDataFromBackend',
      'describeClassQuestion',
      'describeComparison',
      'describeImpact',
      'dismissRevisit',
      'exceptionFor',
      'focusWindow',
      'forgetDecision',
      'getConfig',
      'getDecisions',
      'getImmovableList',
      'getInvitePrompt',
      'getPersonRuleOverrides',
      'getQuietedRules',
      'getRuleChanges',
      'getSuggestion',
      'proposeRelaxation',
      'pullImmovabilityFromBackend',
      'recordDecision',
      'recordInsightFeedback',
      'resetCalibration',
      'resetConfig',
      'resetCorrections',
      'resetDecisions',
      'resetModelClasses',
      'resetPersonRules',
      'resetSkippedClassQuestions',
      'rulesToRevisit',
      'saveCorrection',
      'setConfig',
      'setPersonRules',
      'setStorage',
      'skipClassQuestion',
      'slotsFromText',
      'suggestSlots',
      'syncImmovabilityToBackend',
      'toShareable',
      'toShareableSlot',
      'whatIf',
    ])
  })

  it('analyzes a week through the public entry point', () => {
    const out = api.analyzeWeek([])
    expect(out.insight.isAllClear).toBe(true)
  })
})
