import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { toMinutes, timedEvents } from '../time'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 03 — Insufficient Recovery */
export function checkInsufficientRecovery(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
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
  const c = copy.flags.insufficientRecovery

  if (maxGap < T.recovery.criticalGapMin) {
    return makeFlag(
      {
        ruleId: 'insufficient_recovery',
        tier: 'non-negotiable',
        severity: 'critical',
        title: c.criticalTitle,
        detail: c.critical({ day, gapMin: maxGap }),
        eventIds: [],
      },
      [
        c.evidence.longestGap(maxGap),
        c.evidence.criticalThreshold(T.recovery.criticalGapMin),
        c.evidence.tailExcluded,
      ],
    )
  }
  if (maxGap < T.recovery.warningGapMin) {
    return makeFlag(
      {
        ruleId: 'insufficient_recovery',
        tier: 'non-negotiable',
        severity: 'warning',
        title: c.warningTitle,
        detail: c.warning({ day, gapMin: maxGap }),
        eventIds: [],
      },
      [
        c.evidence.longestGap(maxGap),
        c.evidence.warningThreshold(T.recovery.warningGapMin),
        c.evidence.tailExcluded,
      ],
    )
  }
  return null
}
