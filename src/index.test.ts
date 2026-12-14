import { describe, it, expect } from 'vitest'
import * as api from './index'

describe('public API', () => {
  it('exposes exactly the supported runtime surface', () => {
    expect(Object.keys(api).sort()).toEqual([
      'DEFAULT_WHAT_IF_RULES',
      'EN_COPY',
      'PT_BR_COPY',
      'analyzeWeek',
      'analyzeWeekAsync',
      'classifyEvent',
      'compareSlots',
      'confirmImmovable',
      'createMemoryStorage',
      'deleteImmovabilityDataFromBackend',
      'describeComparison',
      'describeImpact',
      'getConfig',
      'getImmovableList',
      'getInvitePrompt',
      'getQuietedRules',
      'getSuggestion',
      'pullImmovabilityFromBackend',
      'recordInsightFeedback',
      'resetCalibration',
      'resetConfig',
      'resetCorrections',
      'saveCorrection',
      'setConfig',
      'setStorage',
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
