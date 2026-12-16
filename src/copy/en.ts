import type { Copy } from './types'
import { EN_WHAT_IF_COPY } from './whatIf'
import { EN_CLASS_QUESTIONS_COPY } from './classQuestions'
import { weekdayName } from '../time'

const COUNT_WORDS: Record<number, string> = { 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven' }
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n)

export const EN_COPY: Copy = {
  locale: 'en',
  whatIf: EN_WHAT_IF_COPY,
  classQuestions: EN_CLASS_QUESTIONS_COPY,

  dayLabel(date) {
    return weekdayName(date, 'en-US')
  },

  flags: {
    overcommitment: {
      title: 'Overcommitment',
      critical: ({ day, work }) => `${day} has ${work} of scheduled work — likely unrealistic.`,
      warning: ({ day, work }) => `${day} has ${work} of scheduled work — heavy day.`,
      overlapCritical: ({ day, overlap }) =>
        `${day} has ${overlap} of work booked on top of other work — you can't be in both.`,
      overlapWarning: ({ day, overlap }) => `${day} has ${overlap} of work booked on top of other work.`,
      evidence: {
        work: work => `${work} scheduled work`,
        criticalThreshold: limit => `Critical threshold: >${limit} scheduled work`,
        warningThreshold: limit => `Warning threshold: >${limit} scheduled work`,
        overlap: overlap => `${overlap} double-booked`,
        overlapThreshold: minutes => `Double-booking threshold: >=${minutes}min overlap`,
      },
    },
    fragmentation: {
      title: 'Fragmentation',
      critical: ({ day, count }) => `${day} has ${count} separate events — highly fragmented.`,
      warning: ({ day, count }) => `${day} has ${count} separate events — cognitive fragmentation risk.`,
      evidence: {
        count: count => `${count} separate events`,
        criticalThreshold: limit => `Critical threshold: >=${limit} events`,
        warningThreshold: limit => `Warning threshold: >=${limit} events`,
        administrativeExcluded: 'Administrative events excluded from count',
      },
    },
    insufficientRecovery: {
      criticalTitle: 'No Recovery',
      warningTitle: 'Insufficient Recovery',
      critical: ({ day, gapMin }) => `${day} has no gap longer than ${gapMin}min in the workday — critical.`,
      warning: ({ day, gapMin }) => `${day} has no gap longer than ${gapMin}min — not enough to decompress.`,
      evidence: {
        longestGap: min => `Longest inter-event gap: ${min}min`,
        criticalThreshold: limit => `Critical threshold: <${limit}min recovery gap`,
        warningThreshold: limit => `Warning threshold: <${limit}min recovery gap`,
        tailExcluded: 'Tail after the last event excluded',
      },
    },
    impossibleTransition: {
      criticalTitle: 'Impossible Transition',
      warningTitle: 'Risky Transition',
      critical: ({ day, gapMin, fromTitle, fromLocation, toTitle, toLocation }) =>
        `${gapMin <= 0 ? 'Overlap' : `Only ${gapMin}min`} between "${fromTitle}" (${fromLocation}) and "${toTitle}" (${toLocation}) on ${day}.`,
      warning: ({ day, gapMin, fromTitle, toTitle }) =>
        `Only ${gapMin}min between "${fromTitle}" and "${toTitle}" on ${day} — no buffer.`,
      evidence: {
        gap: min => `Transition gap: ${min}min`,
        differentLocations: (from, to) => `Different physical locations: ${from} -> ${to}`,
        criticalThreshold: limit => `Critical threshold: <${limit}min between physical locations`,
        physicalLocation: 'At least one event has a physical location',
        warningThreshold: limit => `Warning threshold: <${limit}min between substantial events`,
      },
    },
    meetingSaturation: {
      title: 'Meeting Saturation',
      critical: ({ day, meetings }) => `${meetings} of meetings on ${day} — no capacity left for work.`,
      warning: ({ day, meetings }) => `${meetings} of meetings on ${day} — heavy synchronous load.`,
      evidence: {
        total: meetings => `${meetings} total meeting time`,
        criticalThreshold: limit => `Critical threshold: >${limit} meetings`,
        warningThreshold: limit => `Warning threshold: >${limit} meetings`,
      },
    },
    lateDaySpill: {
      title: 'Late-Day Spill',
      critical: ({ day, eventTitle, endTime }) => `"${eventTitle}" ends at ${endTime} on ${day}.`,
      warning: ({ day, eventTitle, startTime, work }) =>
        `"${eventTitle}" starts at ${startTime} on ${day} after ${work} already scheduled.`,
      evidence: {
        latestEnd: time => `Latest late event ends at ${time}`,
        criticalThreshold: clock => `Critical threshold: event ends after ${clock}`,
        eventStarts: (title, time) => `"${title}" starts at ${time}`,
        workIncluded: work => `${work} scheduled work before/including late event`,
        warningThreshold: (clock, workLimit) =>
          `Warning threshold: event starts after ${clock} with >${workLimit} work`,
      },
    },
    stackedStakes: {
      title: 'Stacked Stakes',
      critical: ({ day, count, titles }) =>
        `${count} high-stakes events on ${day}: ${titles.map(t => `"${t}"`).join(', ')}.`,
      warning: ({ day, count, titles }) =>
        `${count} high-stakes events on ${day}: ${titles.map(t => `"${t}"`).join(' + ')}.`,
      evidence: {
        detected: count => `${count} high-stakes events detected`,
        criticalThreshold: limit => `Critical threshold: >=${limit} high-stakes events`,
        warningThreshold: limit => `Warning threshold: >=${limit} high-stakes events`,
        detectionNote: 'Detected from title, inferred nature, location, or attendee domain signals',
      },
    },
    falseSlack: {
      title: 'False Slack',
      detail: ({ day, free, shortGaps, shortGapMin }) =>
        `${day} looks like it has ${free} free, but ${shortGaps} gaps are under ${shortGapMin}min — not usable.`,
      evidence: {
        totalFree: free => `${free} total apparent free time`,
        shortGaps: (count, shortGapMin) => `${count} gaps under ${shortGapMin}min`,
        usableGaps: (count, usableGapMin) => `${count} usable gaps of at least ${usableGapMin}min`,
      },
    },
    protectedWorkCollapse: {
      collapseTitle: "Focus Block Won't Survive",
      tooShortTitle: 'Focus Block Too Short',
      squeezedTitle: 'Focus Block Squeezed',
      collapse: ({ day, title, start, meetings }) =>
        `"${title}" at ${start} on ${day} follows ${meetings} of meetings — it won't survive.`,
      tooShort: ({ day, title, start, minutes }) =>
        `"${title}" at ${start} on ${day} is only ${minutes}min — not enough for deep work.`,
      squeezed: ({ day, title, before, after }) =>
        `"${title}" on ${day} has only ${before}min before and ${after}min after — zero margin.`,
      evidence: {
        block: (title, start) => `Focus block: "${title}" at ${start}`,
        meetingsBefore: meetings => `${meetings} of meetings before focus block`,
        criticalThreshold: limit => `Critical threshold: >=${limit} meetings before focus block`,
        duration: min => `Focus block duration: ${min}min`,
        shortThreshold: limit => `Warning threshold: <${limit}min focus block`,
        marginBefore: min => `Margin before: ${min}min`,
        marginAfter: min => `Margin after: ${min}min`,
        squeezedThreshold: limit => `Warning threshold: both margins <${limit}min`,
      },
    },
    deceptiveSafety: {
      title: 'Deceptive Safety',
      detail: ({ day, title, start }) =>
        `${day} looks like your best day — low meetings, focus blocks — but "${title}" at ${start} has zero margin. One delay and it collapses.`,
      evidence: {
        meetingTime: meetings => `${meetings} total meeting time`,
        focusBlocks: count => `${count} focus block(s) detected`,
        marginBefore: (title, margin) =>
          `"${title}" margin before: ${margin === null ? 'no neighbouring event' : `${margin}min`}`,
        marginAfter: (title, margin) =>
          `"${title}" margin after: ${margin === null ? 'no neighbouring event' : `${margin}min`}`,
      },
    },
    badWeekShape: {
      criticalTitle: 'Bad Week Shape',
      consecutiveTitle: 'Consecutive Heavy Days',
      noSlackTitle: 'No Slack Day',
      weekendTitle: 'Weekend Work',
      eveningsTitle: 'Working Evenings',
      critical: ({ days }) =>
        `${days.join(', ')} are all heavy. ${countWord(days.length)} hard days don't feel like ${countWord(days.length).toLowerCase()} hard days — they feel like collapse.`,
      consecutive: ({ first, second }) => `${first} and ${second} are both heavy back-to-back.`,
      noSlack: 'No day this week has a meaningful half-day of breathing room.',
      weekend: ({ days, work }) =>
        `${work} of work is booked on ${days.join(' and ')} — the week has no real weekend.`,
      evenings: ({ days }) =>
        `Work runs into the evening on ${days.join(', ')} — that is a habit, not an exception.`,
      evidence: {
        weekendWork: work => `${work} of work booked on the weekend`,
        weekendThreshold: limit => `Warning threshold: >${limit} of weekend work`,
        eveningDays: days => `Evening work: ${days.join(', ')}`,
        eveningThreshold: (count, after) =>
          `Warning threshold: ${count} or more days with work ending after ${after}`,
        heavyCount: count => `${count} heavy days detected`,
        heavyDays: days => `Heavy days: ${days.join(', ')}`,
        criticalThreshold: limit => `Critical threshold: >=${limit} heavy days`,
        consecutive: (first, second) => `Consecutive heavy days: ${first}, ${second}`,
        consecutiveThreshold: 'Warning threshold: 2 heavy days back-to-back',
        analyzedDays: count => `${count} analyzed days`,
        everyDayAbove: limit => `Every analyzed day has >${limit} scheduled work`,
        noSlackThreshold: 'Warning threshold: no meaningful half-load day',
      },
    },
  },

  eventClassLabels: {
    'high-stakes': 'High-stakes',
    'deep-work': 'Deep work',
    collaborative: 'Collaborative',
    administrative: 'Administrative',
    social: 'Social',
    personal: 'Personal',
    travel: 'Travel',
    recovery: 'Recovery',
  },

  suggestions: {
    genericTitle:
      'This event has a generic title — a specific name helps Lyra read your day more accurately.',
    buffer: (minutesBefore, suggestedMin) =>
      `Only ${minutesBefore}min before this — looks high-stakes. Want to add a ${suggestedMin}-min buffer?`,
    highStakesDescription:
      'This looks like a high-stakes event. A brief description helps Lyra give better context before it.',
    focusTooShort: (minutes, suggestedMin) =>
      `This focus block is only ${minutes}min — not enough for real depth. Worth extending to ${suggestedMin}min?`,
    collaborativeNoAttendees:
      'This looks like a team event but has no attendees — adding them helps Lyra track your collaboration load.',
    invitePrompt: 'Should someone else be in this?',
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
    meeting_saturation: "Cap tomorrow's meetings at 3h — move the rest to async.",
    late_day_spill: 'End the day by 20:00. Move or cancel the late event.',
    stacked_stakes: 'Spread the high-stakes events across the week — move at least one.',
    false_slack: 'Merge the short gaps into one protected 90-min block.',
    protected_work_collapse: 'Move the focus block to a day with fewer meetings before it.',
    deceptive_safety: 'Add at least 15 minutes of buffer before and after each focus block.',
    bad_week_shape: 'Find one day to cut to half-load — even 4h makes a difference.',
  },

  immovableFixes: {
    overcommitment: 'These events are fixed. Remove something else from the day to make room.',
    fragmentation: "These blocks can't move. Group other flexible tasks around them instead.",
    insufficient_recovery:
      'This block is fixed. Protect a 30-min gap elsewhere — block it now before it fills.',
    impossible_transition:
      'Both events are locked in. Start the first one 15 min early to create the buffer you need.',
    meeting_saturation: "These meetings can't move. Turn everything else async and cap responses to 30 min.",
    late_day_spill: 'This event is fixed. Shift your earlier work earlier so the day ends on time.',
    stacked_stakes: 'These are all locked in. Add preparation blocks before each one — book them now.',
    false_slack: 'The schedule is fixed. Merge the apparent gaps into one deliberate 90-min protected block.',
    protected_work_collapse:
      'The surrounding meetings are immovable. Move your focus block to a lighter day.',
    deceptive_safety: "These events can't shift. Add a 15-min buffer before and after each focus block.",
    bad_week_shape: 'Most of these are fixed. Find one optional event to cut — even one gives the week room.',
  },

  allClear: {
    headline: 'Your week looks manageable.',
    body: 'No critical issues detected.',
    evidence: 'No unsuppressed scheduling risks detected',
    fix: 'Keep one focus block protected each day.',
  },

  structural: {
    optional: title => `You're marked optional for "${title}" — decline or skip it.`,
    organizer: title => `You organize "${title}" — move it to a slot that doesn't break the day.`,
    fixedMandatory: title =>
      `"${title}" is fixed and mandatory — negotiate the time rather than absorbing it.`,
  },

  immovableButOptional: title => `"${title}" can't move, but you're optional — decline or skip it.`,
  unknownRule: { headline: day => `${day} has a problem.`, fix: 'Review and adjust.' },

  pending: {
    headline: (day, title) => `${day} breaks if you accept "${title}".`,
    body: (title, hypotheticalBody) => `You haven't accepted "${title}" yet. If you do: ${hypotheticalBody}`,
    evidenceNotAccepted: title => `"${title}" — invite not yet accepted`,
    evidenceOptional: 'You are marked optional on this invite',
    fixOptional: (title, day) => `You're marked optional — decline "${title}" and ${day} holds.`,
    fixProposeNewTime: title => `Propose a new time for "${title}" before accepting.`,
    fixNegotiate: (title, day) =>
      `Negotiate the time before accepting "${title}" — as invited, it breaks ${day}.`,
  },
}
