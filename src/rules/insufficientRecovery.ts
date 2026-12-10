import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { toMinutes, timedEvents } from '../time'
import { isRestEvent } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 03 — Insufficient Recovery */
export function checkInsufficientRecovery(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  // Only look at gaps BETWEEN work events — not the tail after the last one.
  // A day packed 08:00–16:30 with no break should not be saved by an empty evening.
  //
  // Rest (lunch, a workout, a free block) is not load: it neither needs a gap around
  // it nor ends the workday, so the time it takes up counts as gap between the work
  // on either side. Events that overlap are one continuous stretch of work: being
  // double-booked is not a lack of recovery (overcommitment reports it).
  const work = timedEvents(events).filter(e => !isRestEvent(e))
  if (work.length < 2) return null

  const WORKDAY_END = T.workday.endMin
  const interGaps: number[] = []
  let stretches = 1
  let runningEnd = toMinutes(work[0].endTime)
  for (const e of work.slice(1)) {
    const start = toMinutes(e.startTime)
    if (start < runningEnd) {
      runningEnd = Math.max(runningEnd, toMinutes(e.endTime))
      continue
    }
    stretches++
    const aEnd = Math.min(runningEnd, WORKDAY_END)
    const bStart = Math.min(start, WORKDAY_END)
    if (bStart > aEnd) interGaps.push(bStart - aEnd)
    runningEnd = toMinutes(e.endTime)
  }
  if (stretches < 2) return null

  // A couple of meetings back to back on an otherwise light day is not "no room to
  // breathe". The rule is about work that runs on: long in time, or in number of events.
  const lastEnd = Math.min(Math.max(...work.map(e => toMinutes(e.endTime))), WORKDAY_END)
  const span = lastEnd - Math.min(toMinutes(work[0].startTime), WORKDAY_END)
  if (span < T.recovery.longStretchMin && work.length < T.recovery.longStretchEvents) return null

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
