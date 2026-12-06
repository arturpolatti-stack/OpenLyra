import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { timedEvents } from '../time'
import { isFreeBlock } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 02 — Fragmentation */
export function checkFragmentation(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  // Administrative events are expected noise — exclude from fragmentation count
  const fragEvents = timedEvents(events).filter(e => !isFreeBlock(e) && e.nature?.class !== 'administrative')
  const count = fragEvents.length
  const c = copy.flags.fragmentation

  if (count >= T.fragmentation.critical) {
    return makeFlag(
      {
        ruleId: 'fragmentation',
        tier: 'usually-true',
        severity: 'critical',
        title: c.title,
        detail: c.critical({ day, count }),
        eventIds: fragEvents.map(e => e.id),
      },
      [
        c.evidence.count(count),
        c.evidence.criticalThreshold(T.fragmentation.critical),
        c.evidence.administrativeExcluded,
      ],
    )
  }
  if (count >= T.fragmentation.warning) {
    return makeFlag(
      {
        ruleId: 'fragmentation',
        tier: 'usually-true',
        severity: 'warning',
        title: c.title,
        detail: c.warning({ day, count }),
        eventIds: fragEvents.map(e => e.id),
      },
      [
        c.evidence.count(count),
        c.evidence.warningThreshold(T.fragmentation.warning),
        c.evidence.administrativeExcluded,
      ],
    )
  }
  return null
}
