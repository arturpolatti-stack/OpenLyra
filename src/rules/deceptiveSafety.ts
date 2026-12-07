import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, timedEvents, blockMargins } from '../time'
import { isFocusBlock, isMeeting } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Hides the "no neighbouring event" sentinel from user-facing text. */
const visibleMargin = (margin: number): number | null => (margin >= T.noNeighbourMargin ? null : margin)

/** Rule 10 — Deceptive Safety */
export function checkDeceptiveSafety(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
  const c = copy.flags.deceptiveSafety
  const meetingMins = sorted.filter(isMeeting).reduce((sum, e) => sum + durationMinutes(e), 0)

  // Low meeting count but focus blocks present
  if (meetingMins >= T.deceptiveSafety.maxMeetingMin || focusBlocks.length === 0) return null

  // Fire if ANY focus block has no survival margin — the day looks fine but is secretly fragile
  const squeezedBlocks = focusBlocks.filter(block => {
    const { marginBefore, marginAfter } = blockMargins(sorted, block)
    return marginBefore < T.deceptiveSafety.minMarginMin || marginAfter < T.deceptiveSafety.minMarginMin
  })

  if (squeezedBlocks.length > 0) {
    const block = squeezedBlocks[0]
    const { marginBefore, marginAfter } = blockMargins(sorted, block)

    // The squeeze itself is measured (a real neighbour closer than the margin),
    // but whether the block is really protected work is a guess from its title.
    // The engine says "this day is fragile" only when inference agrees with the
    // title; otherwise the flag is a low-confidence warning, which triage drops.
    const corroborated = squeezedBlocks.some(
      b => b.nature?.class === 'deep-work' && b.nature.confidence === 'high',
    )

    return makeFlag(
      {
        ruleId: 'deceptive_safety',
        tier: 'usually-true',
        severity: corroborated ? 'critical' : 'warning',
        title: c.title,
        detail: c.detail({ day: copy.dayLabel(date), title: block.title, start: block.startTime }),
        eventIds: squeezedBlocks.map(b => b.id),
      },
      [
        c.evidence.meetingTime(formatDuration(meetingMins)),
        c.evidence.focusBlocks(focusBlocks.length),
        c.evidence.marginBefore(block.title, visibleMargin(marginBefore)),
        c.evidence.marginAfter(block.title, visibleMargin(marginAfter)),
      ],
      corroborated ? 'medium' : 'low',
    )
  }
  return null
}
