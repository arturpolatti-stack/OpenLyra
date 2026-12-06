import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, timedEvents } from '../time'
import { isMeeting } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 05 — Meeting Saturation */
export function checkMeetingSaturation(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  const meetingEvents = timedEvents(events).filter(isMeeting)
  const meetingMins = meetingEvents.reduce((sum, e) => sum + durationMinutes(e), 0)
  const meetings = formatDuration(meetingMins)
  const c = copy.flags.meetingSaturation

  if (meetingMins > T.meetingSaturation.criticalMin) {
    return makeFlag(
      {
        ruleId: 'meeting_saturation',
        tier: 'non-negotiable',
        severity: 'critical',
        title: c.title,
        detail: c.critical({ day, meetings }),
        eventIds: meetingEvents.map(e => e.id),
      },
      [c.evidence.total(meetings), c.evidence.criticalThreshold(hoursLabel(T.meetingSaturation.criticalMin))],
    )
  }
  if (meetingMins > T.meetingSaturation.warningMin) {
    return makeFlag(
      {
        ruleId: 'meeting_saturation',
        tier: 'non-negotiable',
        severity: 'warning',
        title: c.title,
        detail: c.warning({ day, meetings }),
        eventIds: meetingEvents.map(e => e.id),
      },
      [c.evidence.total(meetings), c.evidence.warningThreshold(hoursLabel(T.meetingSaturation.warningMin))],
    )
  }
  return null
}
