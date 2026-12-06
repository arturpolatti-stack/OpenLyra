import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, formatMinutes, dayLabel, timedEvents, blockMargins } from '../time'
import { isFocusBlock, isMeeting } from '../eventPredicates'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 10 — Deceptive Safety */
export function checkDeceptiveSafety(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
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

    return makeFlag({
      ruleId: 'deceptive_safety',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Deceptive Safety',
      detail: `${dayLabel(date)} looks like your best day — low meetings, focus blocks — but "${block.title}" at ${block.startTime} has zero margin. One delay and it collapses.`,
      eventIds: squeezedBlocks.map(b => b.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      `${focusBlocks.length} focus block(s) detected`,
      `"${block.title}" margin before: ${formatMinutes(marginBefore)}`,
      `"${block.title}" margin after: ${formatMinutes(marginAfter)}`,
    ])
  }
  return null
}
