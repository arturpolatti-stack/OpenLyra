import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { toMinutes, durationMinutes, formatDuration, timedEvents } from '../time'
import { isWorkEvent } from '../eventPredicates'
import { THRESHOLDS, hoursLabel, clockLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 06 — Late-Day Spill */
export function checkLateDaySpill(events: CalendarEvent[], date: string, { copy }: RuleContext): Flag | null {
  const day = copy.dayLabel(date)
  const sorted = timedEvents(events)
  const workMins = sorted.filter(isWorkEvent).reduce((sum, e) => sum + durationMinutes(e), 0)

  const c = copy.flags.lateDaySpill
  const lateEvents = sorted.filter(e => toMinutes(e.endTime) > T.lateDay.criticalEndMin)
  const spillEvents = sorted.filter(
    e =>
      toMinutes(e.startTime) >= T.lateDay.spillStartMin &&
      isWorkEvent(e) &&
      workMins > T.lateDay.spillMinWorkMin,
  )

  if (lateEvents.length > 0) {
    const e = lateEvents[0]
    return makeFlag(
      {
        ruleId: 'late_day_spill',
        tier: 'usually-true',
        severity: 'critical',
        title: c.title,
        detail: c.critical({ day, eventTitle: e.title, endTime: e.endTime }),
        eventIds: lateEvents.map(e => e.id),
      },
      [c.evidence.latestEnd(e.endTime), c.evidence.criticalThreshold(clockLabel(T.lateDay.criticalEndMin))],
    )
  }
  if (spillEvents.length > 0) {
    const e = spillEvents[0]
    return makeFlag(
      {
        ruleId: 'late_day_spill',
        tier: 'usually-true',
        severity: 'warning',
        title: c.title,
        detail: c.warning({
          day,
          eventTitle: e.title,
          startTime: e.startTime,
          work: formatDuration(workMins),
        }),
        eventIds: spillEvents.map(e => e.id),
      },
      [
        c.evidence.eventStarts(e.title, e.startTime),
        c.evidence.workIncluded(formatDuration(workMins)),
        c.evidence.warningThreshold(
          clockLabel(T.lateDay.spillStartMin),
          hoursLabel(T.lateDay.spillMinWorkMin),
        ),
      ],
    )
  }
  return null
}
