import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, timedEvents } from '../time'
import { isWorkEvent } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 01 — Overcommitment */
export function checkOvercommitment(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  const workEvents = timedEvents(events).filter(isWorkEvent)
  const workMins = workEvents.reduce((sum, e) => sum + durationMinutes(e), 0)
  const work = formatDuration(workMins)
  const c = copy.flags.overcommitment

  if (workMins > T.overcommitment.criticalMin) {
    return makeFlag(
      {
        ruleId: 'overcommitment',
        tier: 'usually-true',
        severity: 'critical',
        title: c.title,
        detail: c.critical({ day, work }),
        eventIds: workEvents.map(e => e.id),
      },
      [c.evidence.work(work), c.evidence.criticalThreshold(hoursLabel(T.overcommitment.criticalMin))],
    )
  }
  if (workMins > T.overcommitment.warningMin) {
    return makeFlag(
      {
        ruleId: 'overcommitment',
        tier: 'usually-true',
        severity: 'warning',
        title: c.title,
        detail: c.warning({ day, work }),
        eventIds: workEvents.map(e => e.id),
      },
      [c.evidence.work(work), c.evidence.warningThreshold(hoursLabel(T.overcommitment.warningMin))],
    )
  }
  return null
}
