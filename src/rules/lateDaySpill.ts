import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { toMinutes, durationMinutes, formatDuration, dayLabel, timedEvents } from '../time'
import { isWorkEvent } from '../eventPredicates'
import { THRESHOLDS, hoursLabel, clockLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 06 — Late-Day Spill */
export function checkLateDaySpill(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const workMins = sorted.filter(isWorkEvent).reduce((sum, e) => sum + durationMinutes(e), 0)

  const lateEvents = sorted.filter(e => toMinutes(e.endTime) > T.lateDay.criticalEndMin)
  const spillEvents = sorted.filter(
    e => toMinutes(e.startTime) >= T.lateDay.spillStartMin && isWorkEvent(e) && workMins > T.lateDay.spillMinWorkMin
  )

  if (lateEvents.length > 0) {
    const e = lateEvents[0]
    return makeFlag({
      ruleId: 'late_day_spill',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Late-Day Spill',
      detail: `"${e.title}" ends at ${e.endTime} on ${dayLabel(date)}.`,
      eventIds: lateEvents.map(e => e.id),
    }, [
      `Latest late event ends at ${e.endTime}`,
      `Critical threshold: event ends after ${clockLabel(T.lateDay.criticalEndMin)}`,
    ])
  }
  if (spillEvents.length > 0) {
    const e = spillEvents[0]
    return makeFlag({
      ruleId: 'late_day_spill',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Late-Day Spill',
      detail: `"${e.title}" starts at ${e.startTime} on ${dayLabel(date)} after ${formatDuration(workMins)} already scheduled.`,
      eventIds: spillEvents.map(e => e.id),
    }, [
      `"${e.title}" starts at ${e.startTime}`,
      `${formatDuration(workMins)} scheduled work before/including late event`,
      `Warning threshold: event starts after ${clockLabel(T.lateDay.spillStartMin)} with >${hoursLabel(T.lateDay.spillMinWorkMin)} work`,
    ])
  }
  return null
}
