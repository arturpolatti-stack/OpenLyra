import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { toMinutes, formatMinutes, dayLabel, timedEvents } from '../time'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 03 — Insufficient Recovery */
export function checkInsufficientRecovery(events: CalendarEvent[], date: string): Flag | null {
  // Only look at gaps BETWEEN events — not the tail after the last one.
  // A day packed 08:00–16:30 with no break should not be saved by an empty evening.
  const sorted = timedEvents(events)
  if (sorted.length < 2) return null

  const WORKDAY_END = T.workday.endMin
  const interGaps: number[] = []
  for (let i = 0; i < sorted.length - 1; i++) {
    const aEnd = Math.min(toMinutes(sorted[i].endTime), WORKDAY_END)
    const bStart = Math.min(toMinutes(sorted[i + 1].startTime), WORKDAY_END)
    if (bStart > aEnd) interGaps.push(bStart - aEnd)
  }

  const maxGap = interGaps.length > 0 ? Math.max(...interGaps) : 0

  if (maxGap < T.recovery.criticalGapMin) {
    return makeFlag({
      ruleId: 'insufficient_recovery',
      tier: 'non-negotiable',
      severity: 'critical',
      title: 'No Recovery',
      detail: `${dayLabel(date)} has no gap longer than ${maxGap}min in the workday — critical.`,
      eventIds: [],
    }, [
      `Longest inter-event gap: ${formatMinutes(maxGap)}`,
      `Critical threshold: <${T.recovery.criticalGapMin}min recovery gap`,
      'Tail after the last event excluded',
    ])
  }
  if (maxGap < T.recovery.warningGapMin) {
    return makeFlag({
      ruleId: 'insufficient_recovery',
      tier: 'non-negotiable',
      severity: 'warning',
      title: 'Insufficient Recovery',
      detail: `${dayLabel(date)} has no gap longer than ${maxGap}min — not enough to decompress.`,
      eventIds: [],
    }, [
      `Longest inter-event gap: ${formatMinutes(maxGap)}`,
      `Warning threshold: <${T.recovery.warningGapMin}min recovery gap`,
      'Tail after the last event excluded',
    ])
  }
  return null
}
