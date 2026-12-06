/**
 * User-facing insight copy, kept apart from the rules.
 *
 * The rules decide WHAT is wrong; this catalog decides how it is worded.
 * Pass a different `Copy` (for example a translation) through the engine
 * options to localise the headline, fix and pending-invite wording.
 *
 * Note: `Flag.title`, `Flag.detail` and `Flag.evidence` are diagnostic text
 * produced by the rules themselves and are English-only for now.
 */

import type { RuleId } from './types'

export interface Copy {
  /** Long weekday name for a YYYY-MM-DD date. */
  dayLabel(date: string): string
  headlines: Record<RuleId, (day: string) => string>
  fixes: Record<RuleId, string>
  /** Fixes used when every involved event is immovable. */
  immovableFixes: Record<RuleId, string>
  /** Shown when no rule produced a surfaceable flag. */
  fallback: { headline: string; body: string; evidence: string; fix: string }
  structural: {
    optional(title: string): string
    organizer(title: string): string
    fixedMandatory(title: string): string
  }
  immovableButOptional(title: string): string
  fallbackHeadline(day: string): string
  fallbackFix: string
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

export const EN_COPY: Copy = {
  dayLabel(date) {
    const d = new Date(date + 'T12:00:00')
    return d.toLocaleDateString('en-US', { weekday: 'long' })
  },

  headlines: {
    overcommitment: day => `${day} looks like it breaks.`,
    fragmentation: day => `${day} is too scattered to be productive.`,
    insufficient_recovery: day => `${day} has no room to breathe.`,
    impossible_transition: day => `${day} has a transition that won't work.`,
    meeting_saturation: day => `${day} is all meetings — there's no day left.`,
    late_day_spill: day => `${day} spills too far into the evening.`,
    stacked_stakes: day => `${day} stacks too many high-stakes events.`,
    false_slack: day => `${day} looks free. It isn't.`,
    protected_work_collapse: day => `${day}'s focus block probably won't survive.`,
    deceptive_safety: day => `${day} looks like your best day. It isn't.`,
    bad_week_shape: () => 'This week is shaped to collapse.',
  },

  fixes: {
    overcommitment: 'Move one non-critical event to next week or cut it entirely.',
    fragmentation: 'Batch the smaller events into one 30-min block or defer them.',
    insufficient_recovery: 'Protect a 45-min gap mid-day — block it now before something fills it.',
    impossible_transition: 'Add 30 min of travel buffer or move the second event.',
    meeting_saturation: 'Cap tomorrow\'s meetings at 3h — move the rest to async.',
    late_day_spill: 'End the day by 20:00. Move or cancel the late event.',
    stacked_stakes: 'Spread the high-stakes events across the week — move at least one.',
    false_slack: 'Merge the short gaps into one protected 90-min block.',
    protected_work_collapse: 'Move the focus block to a day with fewer meetings before it.',
    deceptive_safety: 'Add at least 15 minutes of buffer before and after each focus block.',
    bad_week_shape: 'Find one day to cut to half-load — even 4h makes a difference.',
  },

  immovableFixes: {
    overcommitment: 'These events are fixed. Remove something else from the day to make room.',
    fragmentation: 'These blocks can\'t move. Group other flexible tasks around them instead.',
    insufficient_recovery: 'This block is fixed. Protect a 30-min gap elsewhere — block it now before it fills.',
    impossible_transition: 'Both events are locked in. Start the first one 15 min early to create the buffer you need.',
    meeting_saturation: 'These meetings can\'t move. Turn everything else async and cap responses to 30 min.',
    late_day_spill: 'This event is fixed. Shift your earlier work earlier so the day ends on time.',
    stacked_stakes: 'These are all locked in. Add preparation blocks before each one — book them now.',
    false_slack: 'The schedule is fixed. Merge the apparent gaps into one deliberate 90-min protected block.',
    protected_work_collapse: 'The surrounding meetings are immovable. Move your focus block to a lighter day.',
    deceptive_safety: 'These events can\'t shift. Add a 15-min buffer before and after each focus block.',
    bad_week_shape: 'Most of these are fixed. Find one optional event to cut — even one gives the week room.',
  },

  fallback: {
    headline: 'Your week looks manageable.',
    body: 'No critical issues detected.',
    evidence: 'No unsuppressed scheduling risks detected',
    fix: 'Keep one focus block protected each day.',
  },

  structural: {
    optional: title => `You're marked optional for "${title}" — decline or skip it.`,
    organizer: title => `You organize "${title}" — move it to a slot that doesn't break the day.`,
    fixedMandatory: title => `"${title}" is fixed and mandatory — negotiate the time rather than absorbing it.`,
  },

  immovableButOptional: title => `"${title}" can't move, but you're optional — decline or skip it.`,
  fallbackHeadline: day => `${day} has a problem.`,
  fallbackFix: 'Review and adjust.',

  pending: {
    headline: (day, title) => `${day} breaks if you accept "${title}".`,
    body: (title, hypotheticalBody) =>
      `You haven't accepted "${title}" yet. If you do: ${hypotheticalBody}`,
    evidenceNotAccepted: title => `"${title}" — invite not yet accepted`,
    evidenceOptional: 'You are marked optional on this invite',
    fixOptional: (title, day) => `You're marked optional — decline "${title}" and ${day} holds.`,
    fixProposeNewTime: title => `Propose a new time for "${title}" before accepting.`,
    fixNegotiate: (title, day) =>
      `Negotiate the time before accepting "${title}" — as invited, it breaks ${day}.`,
  },
}
