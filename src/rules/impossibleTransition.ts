import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { formatMinutes, dayLabel, timedEvents, gapBetween } from '../time'
import { isFocusBlock, isLifeEvent, isFreeBlock, isSubstantialEvent } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 04 — Impossible Transition */
export function checkImpossibleTransition(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events).filter(e => !isFreeBlock(e) && !isLifeEvent(e))
  let worstFlag: Flag | null = null

  // Returns true if an event has no physical location (null, empty, or remote-only)
  const isRemoteOrNull = (e: CalendarEvent) =>
    !e.location || e.location.toLowerCase().includes('online')
  const normalizedLocation = (location: string) => location.trim().toLowerCase()

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]

    // Skip: transitioning into a solo focus block requires no physical movement
    if (isFocusBlock(b) && !b.location) continue

    const gap = gapBetween(a, b)

    const differentLocations =
      a.location &&
      b.location &&
      !isRemoteOrNull(a) &&
      !isRemoteOrNull(b) &&
      normalizedLocation(a.location) !== normalizedLocation(b.location)

    if (differentLocations && gap < T.transition.criticalGapMin) {
      const flag: Flag = makeFlag({
        ruleId: 'impossible_transition',
        tier: 'non-negotiable',
        severity: 'critical',
        title: 'Impossible Transition',
        detail: `${gap <= 0 ? 'Overlap' : `Only ${gap}min`} between "${a.title}" (${a.location}) and "${b.title}" (${b.location}) on ${dayLabel(date)}.`,
        eventIds: [a.id, b.id],
      }, [
        `Transition gap: ${formatMinutes(gap)}`,
        `Different physical locations: ${a.location} -> ${b.location}`,
        `Critical threshold: <${T.transition.criticalGapMin}min between physical locations`,
      ])
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (isSubstantialEvent(a) && isSubstantialEvent(b) && gap < T.transition.warningGapMin && !(isRemoteOrNull(a) && isRemoteOrNull(b))) {
      // Warning only fires when at least one event has a physical location
      const flag: Flag = makeFlag({
        ruleId: 'impossible_transition',
        tier: 'non-negotiable',
        severity: 'warning',
        title: 'Risky Transition',
        detail: `Only ${gap}min between "${a.title}" and "${b.title}" on ${dayLabel(date)} — no buffer.`,
        eventIds: [a.id, b.id],
      }, [
        `Transition gap: ${formatMinutes(gap)}`,
        'At least one event has a physical location',
        `Warning threshold: <${T.transition.warningGapMin}min between substantial events`,
      ])
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}
