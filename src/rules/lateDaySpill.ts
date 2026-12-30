import { BUSINESS_GUEST_KEYWORDS } from '../keywords'
import { hasKeyword } from '../textMatch'
import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { toMinutes, durationMinutes, formatDuration, timedEvents } from '../time'
import { isEvidencedWork, isWorkEvent } from '../eventPredicates'
import { THRESHOLDS, hoursLabel, clockLabel } from '../thresholds'

const T = THRESHOLDS

/**
 * Dinner with friends until eleven is a good evening; dinner with a client is work. Something the
 * person does alone and Lyra knows nothing about counts only at the end of a full day of work.
 */
function isLateWork(e: CalendarEvent, afterFullDay: boolean): boolean {
  if (!isWorkEvent(e)) return hasKeyword(e.title.toLowerCase(), BUSINESS_GUEST_KEYWORDS)
  return isEvidencedWork(e) || e.attendees.length > 1 || afterFullDay
}

/** Rule 06 — Late-Day Spill */
export function checkLateDaySpill(events: CalendarEvent[], date: string, { copy }: RuleContext): Flag | null {
  const day = copy.dayLabel(date)
  const sorted = timedEvents(events)
  const workMins = sorted.filter(isWorkEvent).reduce((sum, e) => sum + durationMinutes(e), 0)

  const c = copy.flags.lateDaySpill
  const lateEvents = sorted.filter(
    e =>
      toMinutes(e.endTime) > T.lateDay.criticalEndMin &&
      isLateWork(e, workMins - durationMinutes(e) >= T.lateDay.spillMinWorkMin),
  )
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
