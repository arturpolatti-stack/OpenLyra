import { analyzeWeek, type CalendarEvent, type WeekAnalysis } from '@engine/rulesEngine'
import { createMemoryStorage, setStorage } from '@engine/storage'

/**
 * The engine learns from what it sees (immovable meetings, corrections).
 * The playground gives each run a fresh in-memory store, so every sample week
 * gives the same answer as the golden tests and nothing is written to the
 * browser.
 */
export function analyzeFresh(events: CalendarEvent[]): WeekAnalysis {
  setStorage(createMemoryStorage())
  return analyzeWeek(events)
}
