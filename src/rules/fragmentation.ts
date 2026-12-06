import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { dayLabel, timedEvents } from '../time'
import { isFreeBlock } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 02 — Fragmentation */
export function checkFragmentation(events: CalendarEvent[], date: string): Flag | null {
  // Administrative events are expected noise — exclude from fragmentation count
  const fragEvents = timedEvents(events).filter(
    e => !isFreeBlock(e) && e.nature?.class !== 'administrative'
  )
  const count = fragEvents.length

  if (count >= T.fragmentation.critical) {
    return makeFlag({
      ruleId: 'fragmentation',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Fragmentation',
      detail: `${dayLabel(date)} has ${count} separate events — highly fragmented.`,
      eventIds: fragEvents.map(e => e.id),
    }, [
      `${count} separate events`,
      `Critical threshold: >=${T.fragmentation.critical} events`,
      'Administrative events excluded from count',
    ])
  }
  if (count >= T.fragmentation.warning) {
    return makeFlag({
      ruleId: 'fragmentation',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Fragmentation',
      detail: `${dayLabel(date)} has ${count} separate events — cognitive fragmentation risk.`,
      eventIds: fragEvents.map(e => e.id),
    }, [
      `${count} separate events`,
      `Warning threshold: >=${T.fragmentation.warning} events`,
      'Administrative events excluded from count',
    ])
  }
  return null
}
