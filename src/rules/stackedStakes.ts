import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { timedEvents } from '../time'
import { isStakesEvent } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 07 — Stacked Stakes */
export function checkStackedStakes(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  const stakeEvents = timedEvents(events).filter(isStakesEvent)
  const titles = stakeEvents.map(e => e.title)
  const c = copy.flags.stackedStakes

  if (stakeEvents.length >= T.stackedStakes.critical) {
    return makeFlag(
      {
        ruleId: 'stacked_stakes',
        tier: 'usually-true',
        severity: 'critical',
        title: c.title,
        detail: c.critical({ day, count: stakeEvents.length, titles }),
        eventIds: stakeEvents.map(e => e.id),
      },
      [
        c.evidence.detected(stakeEvents.length),
        c.evidence.criticalThreshold(T.stackedStakes.critical),
        c.evidence.detectionNote,
      ],
    )
  }
  if (stakeEvents.length >= T.stackedStakes.warning) {
    return makeFlag(
      {
        ruleId: 'stacked_stakes',
        tier: 'usually-true',
        severity: 'warning',
        title: c.title,
        detail: c.warning({ day, count: stakeEvents.length, titles }),
        eventIds: stakeEvents.map(e => e.id),
      },
      [
        c.evidence.detected(stakeEvents.length),
        c.evidence.warningThreshold(T.stackedStakes.warning),
        c.evidence.detectionNote,
      ],
    )
  }
  return null
}
