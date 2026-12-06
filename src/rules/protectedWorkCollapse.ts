import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { toMinutes, durationMinutes, formatDuration, timedEvents, blockMargins } from '../time'
import { isFocusBlock, isMeeting } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 09 — Protected Work Collapse */
export function checkProtectedWorkCollapse(
  events: CalendarEvent[],
  date: string,
  { copy }: RuleContext,
): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
  let worstFlag: Flag | null = null
  const day = copy.dayLabel(date)
  const c = copy.flags.protectedWorkCollapse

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
      const flag: Flag = makeFlag(
        {
          ruleId: 'protected_work_collapse',
          tier: 'usually-true',
          severity: 'critical',
          title: c.collapseTitle,
          detail: c.collapse({
            day,
            title: block.title,
            start: block.startTime,
            meetings: formatDuration(meetingMinsBefore),
          }),
          eventIds: [block.id],
        },
        [
          c.evidence.block(block.title, block.startTime),
          c.evidence.meetingsBefore(formatDuration(meetingMinsBefore)),
          c.evidence.criticalThreshold(hoursLabel(T.protectedWork.meetingsBeforeMin)),
        ],
      )
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (blockDuration < T.protectedWork.minBlockMin) {
      const flag: Flag = makeFlag(
        {
          ruleId: 'protected_work_collapse',
          tier: 'usually-true',
          severity: 'warning',
          title: c.tooShortTitle,
          detail: c.tooShort({ day, title: block.title, start: block.startTime, minutes: blockDuration }),
          eventIds: [block.id],
        },
        [
          c.evidence.block(block.title, block.startTime),
          c.evidence.duration(blockDuration),
          c.evidence.shortThreshold(T.protectedWork.minBlockMin),
        ],
      )
      if (!worstFlag) worstFlag = flag
    } else if (marginBefore < T.protectedWork.minMarginMin && marginAfter < T.protectedWork.minMarginMin) {
      const flag: Flag = makeFlag(
        {
          ruleId: 'protected_work_collapse',
          tier: 'usually-true',
          severity: 'warning',
          title: c.squeezedTitle,
          detail: c.squeezed({ day, title: block.title, before: marginBefore, after: marginAfter }),
          eventIds: [block.id],
        },
        [
          c.evidence.block(block.title, block.startTime),
          c.evidence.marginBefore(marginBefore),
          c.evidence.marginAfter(marginAfter),
          c.evidence.squeezedThreshold(T.protectedWork.minMarginMin),
        ],
      )
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}
