/**
 * Every numeric threshold the rules use, in one place.
 * Times are minutes since midnight; durations and gaps are minutes.
 * These are starting values meant to be tuned from real data.
 */

export const THRESHOLDS = {
  workday: { startMin: 8 * 60, endMin: 20 * 60 },
  heavyDayWorkMin: 7 * 60,
  substantialEventMin: 30,
  /** Margin reported when a focus block has nothing before/after it. */
  noNeighbourMargin: 999,

  overcommitment: { criticalMin: 9 * 60, warningMin: 7 * 60 },
  fragmentation: { critical: 7, warning: 5 },
  recovery: { criticalGapMin: 20, warningGapMin: 45 },
  transition: { criticalGapMin: 15, warningGapMin: 10 },
  meetingSaturation: { criticalMin: 6 * 60, warningMin: 4 * 60 },
  lateDay: { criticalEndMin: 21 * 60, spillStartMin: 20 * 60 + 30, spillMinWorkMin: 6 * 60 },
  stackedStakes: { critical: 4, warning: 2 },
  falseSlack: {
    minFreeMin: 90,
    minFreeFragmentedMin: 30,
    shortGapMin: 20,
    usableGapMin: 30,
    minShortGaps: 3,
    maxUsableGaps: 1,
  },
  protectedWork: { meetingsBeforeMin: 4 * 60, minBlockMin: 60, minMarginMin: 15 },
  deceptiveSafety: { maxMeetingMin: 4 * 60, minMarginMin: 15 },
  weekShape: { criticalHeavyDays: 3, slackWorkMin: 4 * 60, minDaysForNoSlack: 4 },
} as const

export const hoursLabel = (min: number): string => `${min / 60}h`

export const clockLabel = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
