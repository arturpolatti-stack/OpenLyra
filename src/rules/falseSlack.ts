import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { formatDuration, workdayGaps } from '../time'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 08 — False Slack */
export function checkFalseSlack(events: CalendarEvent[], date: string, { copy }: RuleContext): Flag | null {
  const day = copy.dayLabel(date)
  const gapList = workdayGaps(events)
  const totalFreeMin = gapList.reduce((s, g) => s + g, 0)
  const shortGaps = gapList.filter(g => g < T.falseSlack.shortGapMin)
  const usableGaps = gapList.filter(g => g >= T.falseSlack.usableGapMin)

  // Primary: plenty of free time but almost all fragmented
  const primaryCondition =
    totalFreeMin > T.falseSlack.minFreeMin &&
    shortGaps.length >= T.falseSlack.minShortGaps &&
    usableGaps.length <= T.falseSlack.maxUsableGaps

  // Secondary: less free time but ALL of it is in unusable fragments (extreme fragmentation)
  const secondaryCondition =
    totalFreeMin > T.falseSlack.minFreeFragmentedMin &&
    shortGaps.length >= T.falseSlack.minShortGaps &&
    usableGaps.length === 0

  if (primaryCondition || secondaryCondition) {
    const c = copy.flags.falseSlack
    return makeFlag(
      {
        ruleId: 'false_slack',
        tier: 'usually-true',
        severity: 'warning',
        title: c.title,
        detail: c.detail({
          day,
          free: formatDuration(totalFreeMin),
          shortGaps: shortGaps.length,
          shortGapMin: T.falseSlack.shortGapMin,
        }),
        eventIds: [],
      },
      [
        c.evidence.totalFree(formatDuration(totalFreeMin)),
        c.evidence.shortGaps(shortGaps.length, T.falseSlack.shortGapMin),
        c.evidence.usableGaps(usableGaps.length, T.falseSlack.usableGapMin),
      ],
    )
  }
  return null
}
