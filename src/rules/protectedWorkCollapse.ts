import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { toMinutes, durationMinutes, formatDuration, formatMinutes, dayLabel, timedEvents, blockMargins } from '../time'
import { isFocusBlock, isMeeting } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 09 — Protected Work Collapse */
export function checkProtectedWorkCollapse(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
  let worstFlag: Flag | null = null

  for (const block of focusBlocks) {
    const blockStart = toMinutes(block.startTime)
    const blockEnd = toMinutes(block.endTime)
    const blockDuration = blockEnd - blockStart

    // Meetings before this focus block
    const meetingMinsBefore = sorted
      .filter(e => isMeeting(e) && toMinutes(e.endTime) <= blockStart)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    // Margin: gap before and after
    const { marginBefore, marginAfter } = blockMargins(sorted, block)

    if (meetingMinsBefore >= T.protectedWork.meetingsBeforeMin) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'critical',
        title: 'Focus Block Won\'t Survive',
        detail: `"${block.title}" at ${block.startTime} on ${dayLabel(date)} follows ${formatDuration(meetingMinsBefore)} of meetings — it won't survive.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `${formatDuration(meetingMinsBefore)} of meetings before focus block`,
        `Critical threshold: >=${hoursLabel(T.protectedWork.meetingsBeforeMin)} meetings before focus block`,
      ])
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (blockDuration < T.protectedWork.minBlockMin) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Focus Block Too Short',
        detail: `"${block.title}" at ${block.startTime} on ${dayLabel(date)} is only ${blockDuration}min — not enough for deep work.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `Focus block duration: ${formatMinutes(blockDuration)}`,
        `Warning threshold: <${T.protectedWork.minBlockMin}min focus block`,
      ])
      if (!worstFlag) worstFlag = flag
    } else if (marginBefore < T.protectedWork.minMarginMin && marginAfter < T.protectedWork.minMarginMin) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Focus Block Squeezed',
        detail: `"${block.title}" on ${dayLabel(date)} has only ${marginBefore}min before and ${marginAfter}min after — zero margin.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `Margin before: ${formatMinutes(marginBefore)}`,
        `Margin after: ${formatMinutes(marginAfter)}`,
        `Warning threshold: both margins <${T.protectedWork.minMarginMin}min`,
      ])
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}
