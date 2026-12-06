import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, dayLabel, timedEvents } from '../time'
import { isMeeting } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 05 — Meeting Saturation */
export function checkMeetingSaturation(events: CalendarEvent[], date: string): Flag | null {
  const meetingEvents = timedEvents(events).filter(isMeeting)
  const meetingMins = meetingEvents.reduce((sum, e) => sum + durationMinutes(e), 0)

  if (meetingMins > T.meetingSaturation.criticalMin) {
    return makeFlag({
      ruleId: 'meeting_saturation',
      tier: 'non-negotiable',
      severity: 'critical',
      title: 'Meeting Saturation',
      detail: `${formatDuration(meetingMins)} of meetings on ${dayLabel(date)} — no capacity left for work.`,
      eventIds: meetingEvents.map(e => e.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      `Critical threshold: >${hoursLabel(T.meetingSaturation.criticalMin)} meetings`,
    ])
  }
  if (meetingMins > T.meetingSaturation.warningMin) {
    return makeFlag({
      ruleId: 'meeting_saturation',
      tier: 'non-negotiable',
      severity: 'warning',
      title: 'Meeting Saturation',
      detail: `${formatDuration(meetingMins)} of meetings on ${dayLabel(date)} — heavy synchronous load.`,
      eventIds: meetingEvents.map(e => e.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      `Warning threshold: >${hoursLabel(T.meetingSaturation.warningMin)} meetings`,
    ])
  }
  return null
}
