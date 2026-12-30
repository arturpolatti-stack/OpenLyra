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

  overcommitment: {
    criticalMin: 9 * 60,
    warningMin: 7 * 60,
    /** Minutes of work booked on top of other work (double booking). */
    overlapCriticalMin: 30,
    overlapWarningMin: 15,
  },
  fragmentation: { critical: 7, warning: 5 },
  recovery: {
    criticalGapMin: 20,
    warningGapMin: 45,
    /** A run of work with no real pause only counts as a recovery problem when it is long: this many minutes... */
    longStretchMin: 3 * 60,
    /** ...or this many events. Two meetings back to back on a light day are not. */
    longStretchEvents: 4,
    /** Three events or more in this many minutes without a real pause is a warning, even when the day has a pause elsewhere. */
    longRunWarningMin: 4 * 60,
    longRunMinEvents: 3,
  },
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
  weekShape: {
    criticalHeavyDays: 3,
    slackWorkMin: 4 * 60,
    minDaysForNoSlack: 4,
    /** More than this much work marked on a Saturday and Sunday together is a week-shape warning. */
    weekendWorkMin: 2 * 60,
    /** Work that ends after this time counts as an evening of work... */
    eveningEndMin: 19 * 60 + 30,
    /** ...and this many such days in a week is a pattern. */
    eveningDays: 3,
  },

  /** Event-nature inference. */
  inference: {
    /**
     * With no title evidence, an event with this many attendees or fewer
     * (the person included) is not called collaborative: a lesson, a
     * clinic visit or a call booked by a partner all look like this.
     */
    ambiguousPairMaxAttendees: 2,
    /**
     * With no title evidence, a solo event is called deep work only if it is
     * at least this long. Shorter solo events (a physio visit, a piano lesson,
     * a nap) look the same from the outside, so they stay unclassified.
     */
    circumstantialDeepWorkMinMinutes: 90,
    /**
     * A high-stakes title only counts when the event has other people or starts
     * inside this working day (first and last start hour, inclusive). Solo and
     * outside it, the title alone is a word match ("Bring a board game" at 19:00).
     */
    highStakesDayStartHour: 9,
    highStakesDayEndHour: 17,
  },

  /** In-app suggestions shown next to an event. */
  suggestions: {
    minBufferBeforeHighStakesMin: 15,
    suggestedBufferMin: 30,
    minFocusBlockMin: 60,
    suggestedFocusBlockMin: 90,
  },

  /** Meeting immovability: scores are 0–1 and a meeting is immovable from `scoreThreshold`. */
  immovability: {
    scoreThreshold: 0.5,
    /** Attendee count treated as institutionally fixed when the user has not set a team size. */
    defaultAttendeeThreshold: 8,
    hardcodedPatternScore: 0.5,
    /** Learned score by peak attendee count, first match wins. */
    attendeeTiers: [
      { min: 8, score: 0.35 },
      { min: 6, score: 0.25 },
      { min: 4, score: 0.1 },
    ],
    /** Learned score by number of days a pattern was seen, first match wins. */
    recurrenceTiers: [
      { min: 8, score: 0.2 },
      { min: 4, score: 0.12 },
      { min: 2, score: 0.06 },
    ],
    /** The user organizes the event, so they control it: immovability is capped. */
    organizerScoreCap: 0.2,
    /** Non-declined external attendees make rescheduling expensive. */
    externalAttendeeBonus: 0.25,
  },
} as const

export const hoursLabel = (min: number): string => `${min / 60}h`

export const clockLabel = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
