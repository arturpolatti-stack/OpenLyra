/**
 * Turns flags into the single insight shown to the person: wording comes
 * from a `Copy` catalog, the immovability validation decides what the fix
 * may say.
 */

import type { CalendarEvent, Flag, Insight } from './types'
import { EN_COPY, type Copy } from './copy'
import type { ImmovabilityAssessment } from './meetingImmovability'
import { isPersonalCommitment } from './eventPredicates'

export type AssessImmovability = (event: CalendarEvent) => ImmovabilityAssessment

/** What to call an alert in one line. Two things at once is said as that, not as “too much”. */
export function flagHeadline(flag: Pick<Flag, 'ruleId' | 'kind'>, day: string, copy: Copy = EN_COPY): string {
  return copy.headlines[flag.kind ?? flag.ruleId]?.(day) ?? copy.unknownRule.headline(day)
}

function buildInsight(flag: Flag, date: string, copy: Copy): Insight {
  const day = copy.dayLabel(date)
  return {
    ruleId: flag.ruleId,
    severity: flag.severity,
    confidence: flag.confidence,
    headline: flagHeadline(flag, day, copy),
    body: flag.detail,
    evidence: flag.evidence,
    fix: copy.fixes[flag.kind ?? flag.ruleId] ?? copy.unknownRule.fix,
    affectedDate: date,
    affectedEventIds: flag.eventIds,
  }
}

/** True when the event carries any structural reschedulability field from the provider. */
function hasStructuralSignals(event: CalendarEvent): boolean {
  return (
    event.isOrganizer !== undefined ||
    event.isOptional !== undefined ||
    event.selfResponseStatus !== undefined ||
    event.attendeeDetails !== undefined
  )
}

/**
 * Structural fix targeting: when the involved events carry structural signals,
 * target the most-movable one and choose the verb from facts —
 * decline/skip for optional, move for user-organized, negotiate for
 * immovable-but-mandatory. Returns null when no structural data is present
 * (legacy events keep today's fix copy exactly).
 */
function structuralFix(involved: CalendarEvent[], copy: Copy, assess: AssessImmovability): string | null {
  const structural = involved.filter(hasStructuralSignals)
  if (structural.length === 0) return null

  const assessed = involved
    .map(e => ({ event: e, assessment: assess(e) }))
    .sort((a, b) => a.assessment.score - b.assessment.score)

  // Escapability beats movability: declining removes the load entirely.
  const escapable = assessed.find(a => a.assessment.isEscapable)
  if (escapable) {
    return copy.structural.optional(escapable.event.title)
  }

  const target = assessed[0]
  if (target.event.isOrganizer === true) {
    return copy.structural.organizer(target.event.title)
  }
  if (target.assessment.isImmovable) {
    return copy.structural.fixedMandatory(target.event.title)
  }
  return null
}

/**
 * No time to reach (or leave) a personal commitment: the other event gives way. The person's own
 * calendar marks them as the organiser of their dentist appointment, so the structural fix alone
 * would tell them to move it. Null when neither event, or both, are personal.
 */
function personalTransitionFix(
  flag: Flag,
  involved: CalendarEvent[],
  copy: Copy,
  assess: AssessImmovability,
): string | null {
  if (flag.ruleId !== 'impossible_transition') return null
  const personal = involved.find(isPersonalCommitment)
  const other = involved.find(e => !isPersonalCommitment(e))
  if (!personal || !other) return null
  const { isEscapable, isImmovable } = assess(other)
  if (isEscapable) return copy.structural.optional(other.title)
  if (isImmovable) return copy.structural.fixedMandatory(other.title)
  return copy.structural.keepPersonal(personal.title, other.title)
}

/**
 * Redundancy validator — second reasoning pass before delivering the insight.
 *
 * Takes the top-ranked flag and checks its fix is actionable:
 *   - If ALL affected events are immovable → keep the flag (it's still a real
 *     problem) but rewrite the fix so it's actionable given the constraint.
 *     If one of them is escapable (user is optional), say so — "you can't
 *     move this, but you can skip it" is the better fix.
 *   - If at least one event is movable → use the standard fix, refined to
 *     target the most-movable event when structural signals are available.
 *
 * This ensures the engine never tells the user to reschedule something that
 * cannot be rescheduled. With no flags it returns `allClear`.
 */
export function validateAndRefineInsight(
  rankedFlags: Array<{ flag: Flag; date: string }>,
  immovableEventIds: ReadonlySet<string>,
  allClear: Insight,
  eventsById: ReadonlyMap<string, CalendarEvent>,
  copy: Copy,
  assess: AssessImmovability,
): Insight {
  const top = rankedFlags[0]
  if (!top) return allClear

  const { flag, date } = top
  const insight = buildInsight(flag, date, copy)

  // No affected events recorded → treat as movable, return as-is
  if (flag.eventIds.length === 0) return insight

  const involved = flag.eventIds
    .map(id => eventsById.get(id))
    .filter((e): e is CalendarEvent => e !== undefined)

  const personalFix = personalTransitionFix(flag, involved, copy, assess)
  if (personalFix) return { ...insight, fix: personalFix }

  if (flag.eventIds.every(id => immovableEventIds.has(id))) {
    // Even an immovable set can have an escape hatch: the user is optional.
    const escapable = involved.find(e => assess(e).isEscapable)
    return {
      ...insight,
      fix: escapable
        ? copy.immovableButOptional(escapable.title)
        : (copy.immovableFixes[flag.ruleId] ?? insight.fix),
      isAdaptedForImmovable: true,
    }
  }

  const refined = structuralFix(involved, copy, assess)
  return refined ? { ...insight, fix: refined } : insight
}

/**
 * Build the pending-invite insight: the hypothetical week's critical insight,
 * reframed around the invite that causes it. The rule's math carries the
 * judgment; the framing says "this breaks IF you accept".
 */
export function buildPendingInviteInsight(
  pendingEvent: CalendarEvent,
  hypotheticalInsight: Insight,
  confirmedById: Map<string, CalendarEvent>,
  copy: Copy,
): Insight {
  const day = copy.dayLabel(hypotheticalInsight.affectedDate)

  // The confirmed events involved in the breakage — when the user organizes
  // them, the chain is theirs to shift, so proposing a new time is realistic.
  const conflictsUserOrganized = hypotheticalInsight.affectedEventIds.some(
    id => id !== pendingEvent.id && confirmedById.get(id)?.isOrganizer === true,
  )

  let fix: string
  if (pendingEvent.isOptional === true) {
    fix = copy.pending.fixOptional(pendingEvent.title, day)
  } else if (conflictsUserOrganized) {
    fix = copy.pending.fixProposeNewTime(pendingEvent.title)
  } else {
    fix = copy.pending.fixNegotiate(pendingEvent.title, day)
  }

  return {
    ruleId: hypotheticalInsight.ruleId,
    severity: hypotheticalInsight.severity,
    confidence: 'high',
    headline: copy.pending.headline(day, pendingEvent.title),
    body: copy.pending.body(pendingEvent.title, hypotheticalInsight.body),
    evidence: [
      copy.pending.evidenceNotAccepted(pendingEvent.title),
      ...(pendingEvent.isOptional === true ? [copy.pending.evidenceOptional] : []),
      ...hypotheticalInsight.evidence,
    ],
    fix,
    affectedDate: hypotheticalInsight.affectedDate,
    affectedEventIds: hypotheticalInsight.affectedEventIds,
    isPendingInviteJudgment: true,
    pendingEventId: pendingEvent.id,
  }
}
