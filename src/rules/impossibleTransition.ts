import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { timedEvents, gapBetween } from '../time'
import {
  isFocusBlock,
  isLifeEvent,
  isFreeBlock,
  isPersonalCommitment,
  isSubstantialEvent,
} from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

const neighbours = (events: CalendarEvent[]): [CalendarEvent, CalendarEvent][] =>
  events.slice(1).map((event, i) => [events[i], event])

/** Rule 04 — Impossible Transition */
export function checkImpossibleTransition(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const day = copy.dayLabel(date)
  const candidates = timedEvents(events).filter(e => !isFreeBlock(e))
  const work = candidates.filter(e => !isLifeEvent(e))
  // A meal or a workout bends around the day. The dentist does not, but only its address counts:
  // without one there is no journey to judge.
  const withPersonal = candidates.filter(e => !isLifeEvent(e) || (isPersonalCommitment(e) && e.location))
  const pairs = [
    ...neighbours(work),
    ...neighbours(withPersonal).filter(pair => pair.some(isPersonalCommitment)),
  ]
  let worstFlag: Flag | null = null
  const c = copy.flags.impossibleTransition

  // Returns true if an event has no physical location (null, empty, or remote-only)
  const isRemoteOrNull = (e: CalendarEvent) => !e.location || e.location.toLowerCase().includes('online')
  const normalizedLocation = (location: string) => location.trim().toLowerCase()

  for (const [a, b] of pairs) {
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
      const flag: Flag = makeFlag(
        {
          ruleId: 'impossible_transition',
          tier: 'non-negotiable',
          severity: 'critical',
          title: c.criticalTitle,
          detail: c.critical({
            day,
            gapMin: gap,
            fromTitle: a.title,
            fromLocation: a.location ?? '',
            toTitle: b.title,
            toLocation: b.location ?? '',
          }),
          eventIds: [a.id, b.id],
        },
        [
          c.evidence.gap(gap),
          c.evidence.differentLocations(a.location ?? '', b.location ?? ''),
          c.evidence.criticalThreshold(T.transition.criticalGapMin),
        ],
      )
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (
      !isPersonalCommitment(a) &&
      !isPersonalCommitment(b) &&
      isSubstantialEvent(a) &&
      isSubstantialEvent(b) &&
      gap < T.transition.warningGapMin &&
      !(isRemoteOrNull(a) && isRemoteOrNull(b))
    ) {
      // Warning only fires when at least one event has a physical location
      const flag: Flag = makeFlag(
        {
          ruleId: 'impossible_transition',
          tier: 'non-negotiable',
          severity: 'warning',
          title: c.warningTitle,
          detail: c.warning({ day, gapMin: gap, fromTitle: a.title, toTitle: b.title }),
          eventIds: [a.id, b.id],
        },
        [
          c.evidence.gap(gap),
          c.evidence.physicalLocation,
          c.evidence.warningThreshold(T.transition.warningGapMin),
        ],
      )
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}
