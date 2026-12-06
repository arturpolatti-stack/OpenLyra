import { analyzeWeek, type WeekAnalysis } from '@engine/rulesEngine'
import type { CalendarEvent } from '@engine/rulesEngine'

/**
 * The engine learns from what it sees (immovable meetings, corrections) and
 * keeps that in localStorage. The playground resets it so every run of a
 * sample week gives the same answer as the golden tests.
 */
export function analyzeFresh(events: CalendarEvent[]): WeekAnalysis {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('lyra_')) localStorage.removeItem(key)
    }
  } catch { /* storage unavailable: analysis still runs */ }
  return analyzeWeek(events)
}
