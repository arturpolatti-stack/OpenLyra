// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { analyzeWeek } from './rulesEngine'
import { isStakesEvent } from './eventPredicates'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const ev = (id: string, title: string, s: string, e: string, attendees: number): CalendarEvent => ({
  id,
  title,
  date: '2026-06-02',
  startTime: s,
  endTime: e,
  location: null,
  attendees: Array.from({ length: attendees }, (_, i) => `p${i}@example.com`),
})

beforeEach(() => setStorage(createMemoryStorage()))

describe('a high-stakes word with no people and no working day behind it', () => {
  const stacked = (evening: CalendarEvent) =>
    analyzeWeek([
      ev('a', 'Investor update', '10:00', '11:00', 4),
      ev('b', 'Client presentation', '14:00', '15:30', 5),
      evening,
    ]).insight

  it('is not counted as a third high-stakes event in the alert', () => {
    const insight = stacked(ev('x', 'Bring a board game', '19:00', '21:00', 0))
    expect(insight.ruleId).toBe('stacked_stakes')
    expect(insight.body).toContain('2 high-stakes events')
    expect(insight.affectedEventIds).not.toContain('x')
  })

  it('is still counted with people in the room, or inside the working day', () => {
    expect(isStakesEvent(ev('x', 'Board meeting', '19:00', '21:00', 6))).toBe(true)
    expect(isStakesEvent(ev('x', 'Board meeting', '10:00', '11:00', 0))).toBe(true)
  })

  it('is not counted solo in the evening', () => {
    expect(isStakesEvent(ev('x', 'Board meeting', '19:00', '21:00', 0))).toBe(false)
  })
})
