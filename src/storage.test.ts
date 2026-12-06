// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import { analyzeWeek, type CalendarEvent } from './rulesEngine'
import { setStorage, getStorage, createMemoryStorage } from './storage'
import { confirmImmovable, getImmovableList } from './meetingImmovability'
import { setConfig, getConfig } from './lyraConfig'

afterEach(() => setStorage(null))

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Planning',
  date: '2026-05-19',
  startTime: '10:00',
  endTime: '11:00',
  location: null,
  attendees: [],
  ...o,
})

describe('injectable storage', () => {
  it('works without any localStorage (Node / SSR)', () => {
    expect(typeof (globalThis as { localStorage?: unknown }).localStorage).toBe('undefined')
    expect(() => analyzeWeek([ev()])).not.toThrow()
  })

  it('persists learned state in an injected store', () => {
    const store = createMemoryStorage()
    setStorage(store)
    confirmImmovable('All Hands', '2026-05-19')
    expect(getImmovableList()).toHaveLength(1)
    expect(store.getItem('lyra_immovable_meetings')).toContain('all hands')
  })

  it('isolates state between injected stores', () => {
    setStorage(createMemoryStorage())
    setConfig({ teamSize: 'small' })
    expect(getConfig().teamSize).toBe('small')
    setStorage(createMemoryStorage())
    expect(getConfig().teamSize).toBe('large')
  })

  it('setStorage(null) restores the default store', () => {
    const custom = createMemoryStorage()
    setStorage(custom)
    expect(getStorage()).toBe(custom)
    setStorage(null)
    expect(getStorage()).not.toBe(custom)
  })
})
