import type { CalendarEvent, Flag } from '../types'
import { makeFlag } from '../flags'
import { formatDuration, dayLabel, workdayGaps } from '../time'
import { THRESHOLDS } from '../thresholds'

const T = THRESHOLDS

/** Rule 08 — False Slack */
export function checkFalseSlack(events: CalendarEvent[], date: string): Flag | null {
  const gapList = workdayGaps(events)
  const totalFreeMin = gapList.reduce((s, g) => s + g, 0)
  const shortGaps = gapList.filter(g => g < T.falseSlack.shortGapMin)
  const usableGaps = gapList.filter(g => g >= T.falseSlack.usableGapMin)

  // Primary: plenty of free time but almost all fragmented
  const primaryCondition = totalFreeMin > T.falseSlack.minFreeMin && shortGaps.length >= T.falseSlack.minShortGaps && usableGaps.length <= T.falseSlack.maxUsableGaps

  // Secondary: less free time but ALL of it is in unusable fragments (extreme fragmentation)
  const secondaryCondition = totalFreeMin > T.falseSlack.minFreeFragmentedMin && shortGaps.length >= T.falseSlack.minShortGaps && usableGaps.length === 0

  if (primaryCondition || secondaryCondition) {
    return makeFlag({
      ruleId: 'false_slack',
      tier: 'usually-true',
      severity: 'warning',
      title: 'False Slack',
      detail: `${dayLabel(date)} looks like it has ${formatDuration(totalFreeMin)} free, but ${shortGaps.length} gaps are under ${T.falseSlack.shortGapMin}min — not usable.`,
      eventIds: [],
    }, [
      `${formatDuration(totalFreeMin)} total apparent free time`,
      `${shortGaps.length} gaps under ${T.falseSlack.shortGapMin}min`,
      `${usableGaps.length} usable gaps of at least ${T.falseSlack.usableGapMin}min`,
    ])
  }
  return null
}
