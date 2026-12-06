import type { Flag, DayAnalysis } from '../types'
import { makeFlag } from '../flags'
import { dayLabel } from '../time'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

/** Rule 11 — Bad Week Shape */
export function checkBadWeekShape(days: DayAnalysis[]): Flag | null {
  const heavyDays = days.filter(d => d.isHeavy)

  // No half-day with meaningful slack (no day with < 4h work)
  const noSlackDay = days.every(d => d.totalWorkMinutes > T.weekShape.slackWorkMin)

  if (heavyDays.length >= T.weekShape.criticalHeavyDays) {
    return makeFlag({
      ruleId: 'bad_week_shape',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Bad Week Shape',
      detail: `${heavyDays.map(d => dayLabel(d.date)).join(', ')} are all heavy. Three hard days don't feel like three hard days — they feel like collapse.`,
      eventIds: [],
    }, [
      `${heavyDays.length} heavy days detected`,
      `Heavy days: ${heavyDays.map(d => dayLabel(d.date)).join(', ')}`,
      `Critical threshold: >=${T.weekShape.criticalHeavyDays} heavy days`,
    ])
  }

  // 2 consecutive heavy days
  for (let i = 0; i < days.length - 1; i++) {
    if (days[i].isHeavy && days[i + 1].isHeavy) {
      return makeFlag({
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Consecutive Heavy Days',
        detail: `${dayLabel(days[i].date)} and ${dayLabel(days[i + 1].date)} are both heavy back-to-back.`,
        eventIds: [],
      }, [
        `Consecutive heavy days: ${dayLabel(days[i].date)}, ${dayLabel(days[i + 1].date)}`,
        'Warning threshold: 2 heavy days back-to-back',
      ])
    }
  }

  if (noSlackDay && days.length >= T.weekShape.minDaysForNoSlack) {
    return makeFlag({
      ruleId: 'bad_week_shape',
      tier: 'usually-true',
      severity: 'warning',
      title: 'No Slack Day',
      detail: 'No day this week has a meaningful half-day of breathing room.',
      eventIds: [],
    }, [
      `${days.length} analyzed days`,
      `Every analyzed day has >${hoursLabel(T.weekShape.slackWorkMin)} scheduled work`,
      'Warning threshold: no meaningful half-load day',
    ])
  }

  return null
}
