// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getPersonRuleOverrides, getRuleChanges, setPersonRules } from './personRules'
import { exportRulesFile, importRulesFile, parseRulesFile, RULES_FILE_SCHEMA } from './rulesFile'
import { createMemoryStorage, setStorage } from './storage'
import { DEFAULT_WHAT_IF_RULES, focusWindow, whatIf, type WhatIfRules } from './whatIf'

const file = (rules: unknown, extra: object = {}) => ({ format: 'lyra-rules', version: 1, rules, ...extra })
// Record<keyof …> makes this fail to compile when a rule is added and not listed.
const EVERY_RULE: Record<keyof WhatIfRules, unknown> = {
  dayStart: '08:00',
  dayEnd: '17:00',
  minFocusMin: 90,
  focusDays: [2, 4],
  noMeetingWindows: [{ start: '12:30', end: '13:30' }],
  maxMeetingRunMin: 120,
  runGapMin: 5,
  workDays: [1, 2, 3, 4],
}

describe('exportRulesFile', () => {
  it('states every rule, defaults included', () => {
    expect(exportRulesFile()).toEqual(file({ ...DEFAULT_WHAT_IF_RULES, focusDays: [] }))
    expect(Object.keys(exportRulesFile().rules).sort()).toEqual(Object.keys(EVERY_RULE).sort())
  })

  it('hands out a copy: editing it does not change the defaults', () => {
    exportRulesFile().rules.noMeetingWindows.push({ start: '01:00', end: '02:00' })
    expect(DEFAULT_WHAT_IF_RULES.noMeetingWindows).toHaveLength(1)
  })
})

describe('round trip', () => {
  it('moves every rule to another device', () => {
    setPersonRules(EVERY_RULE as WhatIfRules)
    const text = JSON.stringify(exportRulesFile())
    setStorage(createMemoryStorage())
    expect(importRulesFile(text)).toMatchObject({ ok: true, unknown: [] })
    expect(getPersonRuleOverrides()).toEqual(EVERY_RULE)
    expect(JSON.stringify(exportRulesFile())).toBe(text)
  })

  it('"every day" replaces focus days set on the other device', () => {
    const text = JSON.stringify(exportRulesFile())
    setPersonRules({ focusDays: [2] })
    importRulesFile(text)
    expect(getPersonRuleOverrides().focusDays).toBeUndefined()
  })
})

describe('importRulesFile', () => {
  it('leaves the rules a file does not state, and logs what changed as an import', () => {
    setPersonRules({ runGapMin: 20 }, 'person', 1)
    importRulesFile(file({ minFocusMin: 60 }), 2)
    expect(getPersonRuleOverrides()).toEqual({ runGapMin: 20, minFocusMin: 60 })
    expect(getRuleChanges()[0]).toEqual({ ts: 2, field: 'minFocusMin', from: null, to: 60, via: 'import' })
  })

  it('is all or nothing: one bad rule refuses the file and is named', () => {
    const r = importRulesFile(file({ minFocusMin: 60, workDays: [9], runGapMin: -1 }))
    expect(r).toEqual({ ok: false, problem: 'invalid-rules', fields: ['runGapMin', 'workDays'] })
    expect(getPersonRuleOverrides()).toEqual({})
    expect(getRuleChanges()).toEqual([])
  })

  it('refuses a day that would end before it starts, in the file or against the rules in force', () => {
    expect(importRulesFile(file({ dayStart: '18:00', dayEnd: '09:00' }))).toMatchObject({
      fields: ['dayStart', 'dayEnd'],
    })
    expect(importRulesFile(file({ dayStart: '19:00' }))).toMatchObject({ ok: false, fields: ['dayStart'] })
    expect(getPersonRuleOverrides()).toEqual({})
  })
})

describe('parseRulesFile', () => {
  it('changes nothing', () => {
    expect(parseRulesFile(file(EVERY_RULE)).ok).toBe(true)
    expect(getPersonRuleOverrides()).toEqual({})
  })

  it('names rules it does not know instead of refusing them', () => {
    expect(parseRulesFile(file({ minFocusMin: 60, nap: true }))).toEqual({
      ok: true,
      rules: { minFocusMin: 60 },
      unknown: ['nap'],
    })
  })

  it.each([
    ['unreadable', '{not json'],
    ['unreadable', 'null'],
    ['unreadable', '[]'],
    ['unreadable', undefined],
    ['unreadable', `{"a":"${'x'.repeat(20_000)}"}`],
    ['unreadable', file('text')],
    ['wrong-format', { format: 'other', version: 1, rules: {} }],
    ['wrong-format', { rules: {} }],
    ['wrong-format', file({}, { version: '1' })],
    ['newer-version', file({}, { version: 2 })],
  ])('%s', (problem, input) => {
    expect(parseRulesFile(input)).toEqual({ ok: false, problem, fields: [] })
  })
})

it('the schema lists exactly the rules the engine has', () => {
  expect(Object.keys(RULES_FILE_SCHEMA.properties.rules.properties).sort()).toEqual(
    Object.keys(EVERY_RULE).sort(),
  )
})

it('exported rules can be passed straight to the engine: empty focus days still protect every day', () => {
  const { rules } = exportRulesFile()
  const day = '2026-06-04'
  expect(focusWindow([], day, { rules })).toEqual(focusWindow([], day))
  const slot = { date: day, startTime: '13:00', endTime: '18:00' }
  const strict = { minFocusMin: 240 }
  expect(whatIf([], slot, { rules: { ...rules, ...strict } })).toEqual(whatIf([], slot, { rules: strict }))
})
