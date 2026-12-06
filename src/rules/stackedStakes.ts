import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { dayLabel, timedEvents } from '../time'
import { isStakesEvent } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 07 — Stacked Stakes */
export function checkStackedStakes(events: CalendarEvent[], date: string): Flag | null {
  const stakeEvents = timedEvents(events).filter(isStakesEvent)

  if (stakeEvents.length >= T.stackedStakes.critical) {
    return makeFlag({
      ruleId: 'stacked_stakes',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Stacked Stakes',
      detail: `${stakeEvents.length} high-stakes events on ${dayLabel(date)}: ${stakeEvents.map(e => `"${e.title}"`).join(', ')}.`,
      eventIds: stakeEvents.map(e => e.id),
    }, [
      `${stakeEvents.length} high-stakes events detected`,
      `Critical threshold: >=${T.stackedStakes.critical} high-stakes events`,
      'Detected from title, inferred nature, location, or attendee domain signals',
    ])
  }
  if (stakeEvents.length >= T.stackedStakes.warning) {
    return makeFlag({
      ruleId: 'stacked_stakes',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Stacked Stakes',
      detail: `${stakeEvents.length} high-stakes events on ${dayLabel(date)}: ${stakeEvents.map(e => `"${e.title}"`).join(' + ')}.`,
      eventIds: stakeEvents.map(e => e.id),
    }, [
      `${stakeEvents.length} high-stakes events detected`,
      `Warning threshold: >=${T.stackedStakes.warning} high-stakes events`,
      'Detected from title, inferred nature, location, or attendee domain signals',
    ])
  }
  return null
}
