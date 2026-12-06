import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, dayLabel, timedEvents } from '../time'
import { isWorkEvent } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 01 — Overcommitment */
export function checkOvercommitment(events: CalendarEvent[], date: string): Flag | null {
  const workEvents = timedEvents(events).filter(isWorkEvent)
  const workMins = workEvents.reduce((sum, e) => sum + durationMinutes(e), 0)

  if (workMins > T.overcommitment.criticalMin) {
    return makeFlag({
      ruleId: 'overcommitment',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Overcommitment',
      detail: `${dayLabel(date)} has ${formatDuration(workMins)} of scheduled work — likely unrealistic.`,
      eventIds: workEvents.map(e => e.id),
    }, [
      `${formatDuration(workMins)} scheduled work`,
      `Critical threshold: >${hoursLabel(T.overcommitment.criticalMin)} scheduled work`,
    ])
  }
  if (workMins > T.overcommitment.warningMin) {
    return makeFlag({
      ruleId: 'overcommitment',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Overcommitment',
      detail: `${dayLabel(date)} has ${formatDuration(workMins)} of scheduled work — heavy day.`,
      eventIds: workEvents.map(e => e.id),
    }, [
      `${formatDuration(workMins)} scheduled work`,
      `Warning threshold: >${hoursLabel(T.overcommitment.warningMin)} scheduled work`,
    ])
  }
  return null
}
