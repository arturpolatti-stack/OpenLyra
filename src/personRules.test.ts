// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { getPersonRuleOverrides, getRuleChanges, resetPersonRules, setPersonRules } from './personRules'
import { createMemoryStorage, setStorage, type KeyValueStore } from './storage'

let store: KeyValueStore
beforeEach(() => {
  store = createMemoryStorage()
  setStorage(store)
})

describe('setPersonRules: only well-formed values get in', () => {
  it('keeps valid fields and ignores the rest, field by field', () => {
    setPersonRules({
      dayStart: '8:00' as never, // not HH:MM
      dayEnd: '18:00',
      minFocusMin: -5,
      maxMeetingRunMin: 25 * 60,
      runGapMin: 15,
      workDays: [] as number[],
    })
    expect(getPersonRuleOverrides()).toEqual({ dayEnd: '18:00', runGapMin: 15 })
  })

  it('sorts and de-duplicates days, and rejects a day that does not exist', () => {
    setPersonRules({ workDays: [5, 1, 3, 3, 1], focusDays: [4, 2, 4] })
    expect(getPersonRuleOverrides()).toMatchObject({ workDays: [1, 3, 5], focusDays: [2, 4] })
    setPersonRules({ workDays: [1, 7] })
    setPersonRules({ focusDays: [1.5] as number[] })
    expect(getPersonRuleOverrides()).toMatchObject({ workDays: [1, 3, 5], focusDays: [2, 4] })
  })

  it('accepts only real no-meeting windows, all or nothing', () => {
    setPersonRules({ noMeetingWindows: [{ start: '12:00', end: '13:00' }] })
    expect(getPersonRuleOverrides().noMeetingWindows).toEqual([{ start: '12:00', end: '13:00' }])
    setPersonRules({
      noMeetingWindows: [
        { start: '12:00', end: '13:00' },
        { start: '15:00', end: '14:00' }, // ends before it starts
      ],
    })
    expect(getPersonRuleOverrides().noMeetingWindows).toEqual([{ start: '12:00', end: '13:00' }])
    setPersonRules({ noMeetingWindows: [{ start: '24:30', end: '25:00' }] })
    expect(getPersonRuleOverrides().noMeetingWindows).toEqual([{ start: '12:00', end: '13:00' }])
  })

  it('drops a working day that ends before it starts', () => {
    setPersonRules({ dayStart: '18:00', dayEnd: '09:00' })
    expect(getPersonRuleOverrides()).toEqual({})
  })

  it('treats a stored value that is not an object as no overrides', () => {
    for (const raw of ['null', '"text"', '[1,2]', '{not json', '42']) {
      store.setItem('lyra_whatif_rules', raw)
      expect(getPersonRuleOverrides()).toEqual({})
    }
  })

  it('an empty focusDays goes back to every day, and says so in the log', () => {
    setPersonRules({ focusDays: [2, 4] })
    setPersonRules({ focusDays: [] })
    expect(getPersonRuleOverrides().focusDays).toBeUndefined()
    expect(getRuleChanges()[0]).toMatchObject({ field: 'focusDays', to: null, from: [2, 4] })
    setPersonRules({ focusDays: [] }) // nothing to clear: no new entry
    expect(getRuleChanges()).toHaveLength(2)
  })
})

describe('the log of changes', () => {
  it('records each real change, newest first, with who made it', () => {
    setPersonRules({ minFocusMin: 90 }, 'person', 1000)
    setPersonRules({ minFocusMin: 90 }, 'person', 2000) // same value: nothing to record
    setPersonRules({ minFocusMin: 60 }, 'suggestion' as never, 3000)
    const log = getRuleChanges()
    expect(log.map(c => [c.ts, c.from, c.to])).toEqual([
      [3000, 90, 60],
      [1000, null, 90],
    ])
  })

  it('keeps the last 100 changes only', () => {
    for (let i = 0; i < 130; i++) setPersonRules({ minFocusMin: 30 + i }, 'person', i)
    const log = getRuleChanges()
    expect(log).toHaveLength(100)
    expect(log[0].to).toBe(30 + 129)
  })

  it('ignores damaged entries and a damaged log', () => {
    store.setItem(
      'lyra_whatif_rule_changes',
      JSON.stringify([
        { ts: 1, field: 'runGapMin', from: null, to: 10, via: 'person' },
        null,
        { ts: 'x' },
        'nope',
      ]),
    )
    expect(getRuleChanges()).toHaveLength(1)
    store.setItem('lyra_whatif_rule_changes', '{"not":"a list"}')
    expect(getRuleChanges()).toEqual([])
    store.setItem('lyra_whatif_rule_changes', 'garbage')
    expect(getRuleChanges()).toEqual([])
  })

  it('reset clears the rules and keeps the log', () => {
    setPersonRules({ minFocusMin: 90 })
    resetPersonRules()
    expect(getPersonRuleOverrides()).toEqual({})
    expect(getRuleChanges()).toHaveLength(1)
  })
})

describe('when storage is blocked', () => {
  const blocked: KeyValueStore = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
    removeItem: () => {
      throw new Error('blocked')
    },
  }

  it('never throws and falls back to the defaults', () => {
    setStorage(blocked)
    expect(getPersonRuleOverrides()).toEqual({})
    expect(getRuleChanges()).toEqual([])
    expect(setPersonRules({ minFocusMin: 90 })).toEqual({})
    expect(() => resetPersonRules()).not.toThrow()
  })
})
