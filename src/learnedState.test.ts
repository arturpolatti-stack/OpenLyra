// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import {
  eraseLearnedState,
  exportLearnedState,
  LEARNED_KEYS,
  migrateStorage,
  STORAGE_VERSION,
  VERSION_KEY,
} from './learnedState'
import { createMemoryStorage, setStorage, type KeyValueStore } from './storage'
import { saveCorrection } from './corrections'
import { setConfig } from './lyraConfig'
import { setPersonRules } from './personRules'
import { recordDecision } from './decisions'
import { whatIf } from './whatIf'

interface Fs {
  readdirSync: (p: string) => string[]
  readFileSync: (p: string, enc: 'utf8') => string
}

let store: KeyValueStore
beforeEach(() => {
  store = createMemoryStorage()
  setStorage(store)
})

describe('the list of keys', () => {
  it('names every lyra_* key the source writes (so a new one cannot be forgotten)', async () => {
    const fs = (await import('node:fs' as string)) as Fs
    const path = (await import('node:path' as string)) as { join: (...p: string[]) => string }
    const dir = path.join('src')
    const used = new Set<string>()
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.ts') || file.includes('.test.') || file === 'learnedState.ts') continue
      for (const m of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/'(lyra_[a-z_]+)'/g))
        used.add(m[1])
    }
    expect([...used].sort()).toEqual(Object.keys(LEARNED_KEYS).sort())
  })
})

describe('export and erase', () => {
  it('exports what is stored, and only what is stored', () => {
    expect(exportLearnedState()).toEqual({ version: STORAGE_VERSION, data: {} })
    setConfig({ syncConsent: true })
    saveCorrection('e1', 'Zorbing', 'recovery')
    setPersonRules({ minFocusMin: 90 })
    const { data } = exportLearnedState()
    expect(Object.keys(data).sort()).toEqual(
      expect.arrayContaining(['lyra_config', 'lyra_event_corrections', 'lyra_whatif_rules']),
    )
    expect((data.lyra_config as { syncConsent: boolean }).syncConsent).toBe(true)
  })

  it('erases every engine key, including parts that have no reset of their own', () => {
    for (const key of Object.keys(LEARNED_KEYS)) store.setItem(key, '[]')
    store.setItem(VERSION_KEY, '1')
    store.setItem('someone_elses_key', 'keep me')
    eraseLearnedState()
    for (const key of Object.keys(LEARNED_KEYS)) expect(store.getItem(key)).toBeNull()
    expect(store.getItem(VERSION_KEY)).toBeNull()
    expect(store.getItem('someone_elses_key')).toBe('keep me')
  })

  it('erases what the engine itself wrote', () => {
    setConfig({ syncConsent: true })
    recordDecision(whatIf([], { date: '2026-06-03', startTime: '10:00', endTime: '11:00' }), 'accepted')
    setPersonRules({ minFocusMin: 90 })
    eraseLearnedState()
    expect(exportLearnedState().data).toEqual({})
  })

  it('does not throw when storage is unavailable', () => {
    setStorage({
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    })
    expect(() => eraseLearnedState()).not.toThrow()
    expect(exportLearnedState().data).toEqual({})
    expect(migrateStorage()).toBe(0)
  })
})

describe('migrateStorage', () => {
  it('stamps unversioned data, keeps it, and does nothing the second time', () => {
    setConfig({ syncConsent: true })
    expect(migrateStorage()).toBe(STORAGE_VERSION)
    expect(store.getItem(VERSION_KEY)).toBe(String(STORAGE_VERSION))
    expect(exportLearnedState().data.lyra_config).toBeDefined()
    const stamped = store.getItem(VERSION_KEY)
    expect(migrateStorage()).toBe(STORAGE_VERSION)
    expect(store.getItem(VERSION_KEY)).toBe(stamped)
  })

  it('treats a damaged stamp as no stamp, and never downgrades newer data', () => {
    store.setItem(VERSION_KEY, 'banana')
    expect(migrateStorage()).toBe(STORAGE_VERSION)
    store.setItem(VERSION_KEY, '99')
    expect(migrateStorage()).toBe(99)
    expect(store.getItem(VERSION_KEY)).toBe('99')
  })
})
