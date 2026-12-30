/**
 * The contract every language catalog implements.
 *
 * The rules decide WHAT is wrong; a `Copy` decides how it is worded. Every
 * user-visible string the engine produces goes through here: the insight
 * (headline, fix, pending-invite wording) and the flags behind it (title,
 * detail, evidence). Rules pass facts (numbers, titles, pre-formatted
 * durations) and never build sentences themselves.
 *
 * A catalog is complete by construction: TypeScript refuses a `Copy` that
 * misses a message.
 */

import type { EventClass, RuleId } from '../types'

/** A margin in minutes, or `null` when there is no neighbouring event. */
export type Margin = number | null

export interface FlagCopy {
  overcommitment: {
    title: string
    critical(p: { day: string; work: string }): string
    warning(p: { day: string; work: string }): string
    /** Work booked on top of other work. */
    overlapCritical(p: { day: string; overlap: string }): string
    overlapWarning(p: { day: string; overlap: string }): string
    evidence: {
      work(work: string): string
      criticalThreshold(limit: string): string
      warningThreshold(limit: string): string
      overlap(overlap: string): string
      overlapThreshold(minutes: number): string
    }
  }
  fragmentation: {
    title: string
    critical(p: { day: string; count: number }): string
    warning(p: { day: string; count: number }): string
    evidence: {
      count(count: number): string
      criticalThreshold(limit: number): string
      warningThreshold(limit: number): string
      administrativeExcluded: string
    }
  }
  insufficientRecovery: {
    longRun: (p: { day: string; from: string; to: string; run: string }) => string
    criticalTitle: string
    warningTitle: string
    critical(p: { day: string; gapMin: number }): string
    warning(p: { day: string; gapMin: number }): string
    evidence: {
      longestGap(min: number): string
      criticalThreshold(limitMin: number): string
      warningThreshold(limitMin: number): string
      longestRun: (run: string) => string
      runThreshold: (limit: string) => string
      tailExcluded: string
    }
  }
  impossibleTransition: {
    criticalTitle: string
    warningTitle: string
    critical(p: {
      day: string
      gapMin: number
      fromTitle: string
      fromLocation: string
      toTitle: string
      toLocation: string
    }): string
    warning(p: { day: string; gapMin: number; fromTitle: string; toTitle: string }): string
    evidence: {
      gap(min: number): string
      differentLocations(from: string, to: string): string
      criticalThreshold(limitMin: number): string
      physicalLocation: string
      warningThreshold(limitMin: number): string
    }
  }
  meetingSaturation: {
    title: string
    critical(p: { day: string; meetings: string }): string
    warning(p: { day: string; meetings: string }): string
    evidence: {
      total(meetings: string): string
      criticalThreshold(limit: string): string
      warningThreshold(limit: string): string
    }
  }
  lateDaySpill: {
    title: string
    critical(p: { day: string; eventTitle: string; endTime: string }): string
    warning(p: { day: string; eventTitle: string; startTime: string; work: string }): string
    evidence: {
      latestEnd(time: string): string
      criticalThreshold(clock: string): string
      eventStarts(title: string, time: string): string
      workIncluded(work: string): string
      warningThreshold(clock: string, workLimit: string): string
    }
  }
  stackedStakes: {
    title: string
    critical(p: { day: string; count: number; titles: string[] }): string
    warning(p: { day: string; count: number; titles: string[] }): string
    evidence: {
      detected(count: number): string
      criticalThreshold(limit: number): string
      warningThreshold(limit: number): string
      detectionNote: string
    }
  }
  falseSlack: {
    title: string
    detail(p: { day: string; free: string; shortGaps: number; shortGapMin: number }): string
    evidence: {
      totalFree(free: string): string
      shortGaps(count: number, shortGapMin: number): string
      usableGaps(count: number, usableGapMin: number): string
    }
  }
  protectedWorkCollapse: {
    collapseTitle: string
    tooShortTitle: string
    squeezedTitle: string
    collapse(p: { day: string; title: string; start: string; meetings: string }): string
    tooShort(p: { day: string; title: string; start: string; minutes: number }): string
    squeezed(p: { day: string; title: string; before: number; after: number }): string
    evidence: {
      block(title: string, start: string): string
      meetingsBefore(meetings: string): string
      criticalThreshold(limit: string): string
      duration(min: number): string
      shortThreshold(limitMin: number): string
      marginBefore(min: number): string
      marginAfter(min: number): string
      squeezedThreshold(limitMin: number): string
    }
  }
  deceptiveSafety: {
    title: string
    detail(p: { day: string; title: string; start: string }): string
    evidence: {
      meetingTime(meetings: string): string
      focusBlocks(count: number): string
      marginBefore(title: string, margin: Margin): string
      marginAfter(title: string, margin: Margin): string
    }
  }
  badWeekShape: {
    criticalTitle: string
    consecutiveTitle: string
    noSlackTitle: string
    weekendTitle: string
    eveningsTitle: string
    critical(p: { days: string[] }): string
    consecutive(p: { first: string; second: string }): string
    noSlack: string
    weekend(p: { days: string[]; work: string }): string
    evenings(p: { days: string[] }): string
    evidence: {
      weekendWork(work: string): string
      weekendThreshold(limit: string): string
      eveningDays(days: string[]): string
      eveningThreshold(count: number, after: string): string
      heavyCount(count: number): string
      heavyDays(days: string[]): string
      criticalThreshold(limit: number): string
      consecutive(first: string, second: string): string
      consecutiveThreshold: string
      analyzedDays(count: number): string
      everyDayAbove(limit: string): string
      noSlackThreshold: string
    }
  }
}

/** Wording for the what-if comparison (`describeComparison`). */
export interface WhatIfCopy {
  slot(day: string, start: string, end: string): string
  status: { clean: string; costly: string; blocked: string }
  headline: { clean(slot: string): string; costly(slot: string): string; blocked(slot: string): string }
  reasons: {
    noFreeStretch(minutes: string): string
    focusShrinks(before: string, after: string, minutes: string): string
    window(range: string): string
    run(total: string, limit: string): string
    overlapMovable(title: string, start: string, end: string): string
    overlapFixed(title: string, start: string, end: string): string
    /** The day is marked away by an all-day event. Optional: a catalog without it gets English. */
    awayDay?(title: string): string
    /** The slot lands on an invite not yet answered. Optional: a catalog without it gets English. */
    /** The slot is outside the person's working hours. Optional: a catalog without it gets English. */
    outsideHours?(start: string, end: string): string
    /** The slot is on a day the person does not work. Optional: a catalog without it gets English. */
    nonWorkDay?(day: string): string
    /** The slot falls inside a several-day all-day event that is not an absence. Optional: a catalog without it gets English. */
    multiDay?(title: string): string
    pendingOverlap?(title: string, start: string, end: string): string
    clears(title: string): string
  }
  comparison: { best(slot: string): string; leastBad(slot: string): string; none: string; empty: string }
}

/** Wording for the "what kind of event is this?" question. */
export interface ClassQuestionsCopy {
  prompt(title: string): string
  context(day: string, start: string, end: string, count: number): string
  skip: string
  /** "Also helps with “Zorbing notes”." Optional: a catalog without it gets English. */
  related?(titles: string[]): string
}

export interface Copy {
  /** BCP 47 tag of the catalog, e.g. `en` or `pt-BR`. */
  locale: string
  /** Long weekday name for a YYYY-MM-DD date. */
  dayLabel(date: string): string
  flags: FlagCopy
  /** Optional: a catalog without it gets the English what-if wording. */
  whatIf?: WhatIfCopy
  /** Optional: a catalog without it gets the English wording of the class question. */
  classQuestions?: ClassQuestionsCopy
  eventClassLabels: Record<EventClass, string>
  suggestions: {
    genericTitle: string
    buffer(minutesBefore: number, suggestedMin: number): string
    highStakesDescription: string
    focusTooShort(minutes: number, suggestedMin: number): string
    collaborativeNoAttendees: string
    invitePrompt: string
  }
  /** `double_booking` is overcommitment because two things are at the same time. */
  headlines: Record<RuleId | 'double_booking', (day: string) => string>
  fixes: Record<RuleId | 'double_booking', string>
  /** Fixes used when every involved event is immovable. */
  immovableFixes: Record<RuleId, string>
  /** Shown when no rule produced a surfaceable flag. */
  allClear: { headline: string; body: string; evidence: string; fix: string }
  structural: {
    optional(title: string): string
    organizer(title: string): string
    fixedMandatory(title: string): string
    /** No time to travel to or from a personal commitment: `other` is the one to move. */
    keepPersonal(personal: string, other: string): string
  }
  immovableButOptional(title: string): string
  unknownRule: { headline(day: string): string; fix: string }
  pending: {
    headline(day: string, title: string): string
    body(title: string, hypotheticalBody: string): string
    evidenceNotAccepted(title: string): string
    evidenceOptional: string
    fixOptional(title: string, day: string): string
    fixProposeNewTime(title: string): string
    fixNegotiate(title: string, day: string): string
  }
}
