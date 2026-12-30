import type { CalendarEvent, Flag, DayAnalysis } from '../types'
import type { RuleContext } from './context'
import { makeFlag } from '../flags'
import { durationMinutes, formatDuration, timedEvents, toMinutes } from '../time'
import { isEvidencedWork } from '../eventPredicates'
import { THRESHOLDS, hoursLabel } from '../thresholds'

const T = THRESHOLDS

function isWeekend(date: string): boolean {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}

function workMinutes(day: DayAnalysis): number {
  return timedEvents(day.events)
    .filter(isEvidencedWork)
    .reduce((sum, e) => sum + durationMinutes(e), 0)
}

const eveningWork = (day: DayAnalysis): CalendarEvent[] =>
  timedEvents(day.events)
    .filter(isEvidencedWork)
    .filter(e => toMinutes(e.endTime) > T.weekShape.eveningEndMin)

const ids = (events: CalendarEvent[]): string[] => events.map(e => e.id)

export type WeekShapeMeasure = 'heavy_days' | 'weekend_minutes' | 'evening_days'

/** The numbers the rule reads, for telling whether a change made the week better. */
export const weekShape = (days: DayAnalysis[]): Record<WeekShapeMeasure, number> => ({
  heavy_days: days.filter(d => d.isHeavy).length,
  weekend_minutes: days.filter(d => isWeekend(d.date)).reduce((sum, d) => sum + workMinutes(d), 0),
  evening_days: days.filter(d => eveningWork(d).length > 0).length,
})

const clock = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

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

  // Work booked on the weekend
  const weekendDays = days.filter(d => isWeekend(d.date))
  const weekendWork = weekendDays.reduce((sum, d) => sum + workMinutes(d), 0)
  if (weekendWork > T.weekShape.weekendWorkMin) {
    const weekendLabels = weekendDays.filter(d => workMinutes(d) > 0).map(d => copy.dayLabel(d.date))
    const work = formatDuration(weekendWork)
    return makeFlag(
      {
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'warning',
        title: c.weekendTitle,
        detail: c.weekend({ days: weekendLabels, work }),
        eventIds: weekendDays.flatMap(d => ids(timedEvents(d.events).filter(isEvidencedWork))),
      },
      [c.evidence.weekendWork(work), c.evidence.weekendThreshold(hoursLabel(T.weekShape.weekendWorkMin))],
    )
  }

  // Work running into the evening on several days
  const eveningDays = days.filter(d => eveningWork(d).length > 0)
  if (eveningDays.length >= T.weekShape.eveningDays) {
    const labels = eveningDays.map(d => copy.dayLabel(d.date))
    return makeFlag(
      {
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'warning',
        title: c.eveningsTitle,
        detail: c.evenings({ days: labels }),
        eventIds: eveningDays.flatMap(d => ids(eveningWork(d))),
      },
      [
        c.evidence.eveningDays(labels),
        c.evidence.eveningThreshold(T.weekShape.eveningDays, clock(T.weekShape.eveningEndMin)),
      ],
    )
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
