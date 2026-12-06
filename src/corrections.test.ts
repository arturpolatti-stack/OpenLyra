// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest'
import { loadCorrections, saveCorrection, MAX_CORRECTIONS } from './corrections'
import { classifyEvent } from './eventInference'
import { setStorage, createMemoryStorage } from './storage'
import type { CalendarEvent } from './types'

const ev = (id: string, title: string): CalendarEvent => ({
  id,
  title,
  date: '2026-05-19',
  startTime: '09:00',
  endTime: '10:00',
  location: null,
  attendees: [],
})

let store = createMemoryStorage()
beforeEach(() => {
  store = createMemoryStorage()
  setStorage(store)
})

describe('corrections store', () => {
  it('applies a correction by event id and by title', () => {
    saveCorrection('e1', 'Weekly Sync', 'social')
    expect(classifyEvent(ev('e1', 'Anything'))?.class).toBe('social')
    expect(classifyEvent(ev('other', 'weekly sync'))?.class).toBe('social')
    expect(classifyEvent(ev('e1', 'Anything'))?.signals).toEqual(['user:correction'])
  })

  it('never grows past MAX_CORRECTIONS, dropping the oldest first', () => {
    for (let i = 0; i < MAX_CORRECTIONS + 200; i++) saveCorrection(`id${i}`, `title ${i}`, 'social')
    const keys = [...loadCorrections().keys()]
    expect(keys).toHaveLength(MAX_CORRECTIONS)
    expect(keys).not.toContain('id0')
    expect(keys).toContain(`id${MAX_CORRECTIONS + 199}`)
  })

  it('keeps a re-corrected pattern as the newest entry', () => {
    saveCorrection('a', 'old pattern', 'social')
    for (let i = 0; i < MAX_CORRECTIONS - 2; i++) saveCorrection(`id${i}`, `t${i}`, 'travel')
    saveCorrection('b', 'old pattern', 'personal') // refreshes the pattern
    for (let i = 0; i < 10; i++) saveCorrection(`x${i}`, `y${i}`, 'travel')
    expect(loadCorrections().get('old pattern')).toBe('personal')
  })

  it('orders purely numeric ids by age, not by number', () => {
    saveCorrection('900', 'first', 'social')
    saveCorrection('5', 'second', 'social')
    expect([...loadCorrections().keys()].slice(0, 2)).toEqual(['900', 'first'])
  })

  it('still reads the previous flat-object format', () => {
    store.setItem(
      'lyra_event_corrections',
      JSON.stringify({ e9: 'travel', 'team lunch': 'social', bad: 'nope' }),
    )
    const c = loadCorrections()
    expect(c.get('e9')).toBe('travel')
    expect(c.get('team lunch')).toBe('social')
    expect(c.has('bad')).toBe(false)
  })

  it('treats "__proto__" as plain data and survives garbage', () => {
    saveCorrection('__proto__', '__proto__', 'social')
    expect(loadCorrections().get('__proto__')).toBe('social')
    store.setItem('lyra_event_corrections', '{{{ not json')
    expect(loadCorrections().size).toBe(0)
  })
})
