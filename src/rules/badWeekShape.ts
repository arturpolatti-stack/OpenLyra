import type { Flag, DayAnalysis } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import {} from '../time'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 11 — Bad Week Shape */
export function checkBadWeekShape(days: DayAnalysis[], { copy }: RuleContext): Flag | null {
  const c = copy.flags.badWeekShape
  const heavyDays = days.filter(d => d.isHeavy)
  const heavyLabels = heavyDays.map(d => copy.dayLabel(d.date))

  // No half-day with meaningful slack (no day with < 4h work)
  const noSlackDay = days.every(d => d.totalWorkMinutes > T.weekShape.slackWorkMin)

  if (heavyDays.length >= T.weekShape.criticalHeavyDays) {
    return makeFlag(
      {
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'critical',
        title: c.criticalTitle,
        detail: c.critical({ days: heavyLabels }),
        eventIds: [],
      },
      [
        c.evidence.heavyCount(heavyDays.length),
        c.evidence.heavyDays(heavyLabels),
        c.evidence.criticalThreshold(T.weekShape.criticalHeavyDays),
      ],
    )
  }

  // 2 consecutive heavy days
  for (let i = 0; i < days.length - 1; i++) {
    if (days[i].isHeavy && days[i + 1].isHeavy) {
      const first = copy.dayLabel(days[i].date)
      const second = copy.dayLabel(days[i + 1].date)
      return makeFlag(
        {
          ruleId: 'bad_week_shape',
          tier: 'usually-true',
          severity: 'warning',
          title: c.consecutiveTitle,
          detail: c.consecutive({ first, second }),
          eventIds: [],
        },
        [c.evidence.consecutive(first, second), c.evidence.consecutiveThreshold],
      )
    }
  }

  if (noSlackDay && days.length >= T.weekShape.minDaysForNoSlack) {
    return makeFlag(
      {
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'warning',
        title: c.noSlackTitle,
        detail: c.noSlack,
        eventIds: [],
      },
      [
        c.evidence.analyzedDays(days.length),
        c.evidence.everyDayAbove(hoursLabel(T.weekShape.slackWorkMin)),
        c.evidence.noSlackThreshold,
      ],
    )
  }

  return null
}
