import type { Copy } from './types'
import { EN_WHAT_IF_COPY } from './whatIf'
import { EN_CLASS_QUESTIONS_COPY } from './classQuestions'
import { weekdayName } from '../time'

const COUNT_WORDS: Record<number, string> = { 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven' }
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n)

const join = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`

const list = (titles: string[]): string => join(titles.map(t => `“${t}”`))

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
      critical: ({ day, work }) => `${day} has ${work} of scheduled work, more than most days can hold.`,
      warning: ({ day, work }) => `${day} has ${work} of scheduled work, with little room for anything else.`,
      overlapCritical: ({ day, overlap }) =>
        `${day} has ${overlap} of work booked on top of other work. You can’t be in both.`,
      overlapWarning: ({ day, overlap }) => `${day} has ${overlap} of work booked on top of other work.`,
      evidence: {
        work: work => `${work} scheduled work`,
        criticalThreshold: limit => `Critical threshold: >${limit} scheduled work`,
        warningThreshold: limit => `Warning threshold: >${limit} scheduled work`,
        overlap: overlap => `${overlap} double-booked`,
        overlapThreshold: minutes => `Double-booking threshold: >=${minutes} min overlap`,
      },
    },
    fragmentation: {
      title: 'Fragmentation',
      critical: ({ day, count }) =>
        `${day} is split into ${count} separate events, so it will be hard to concentrate.`,
      warning: ({ day, count }) =>
        `${day} is split into ${count} separate events, so your attention will keep switching.`,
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
      critical: ({ day, gapMin }) =>
        gapMin === 0
          ? `${day} has no break at all between events.`
          : `The longest break on ${day} is ${gapMin} min, too short to rest.`,
      warning: ({ day, gapMin }) =>
        `The longest break on ${day} is ${gapMin} min, not enough to switch off between events.`,
      longRun: ({ day, from, to, run }) =>
        `${day} runs from ${from} to ${to} without a real break: ${run} in one go.`,
      evidence: {
        longestGap: min => `Longest inter-event gap: ${min} min`,
        criticalThreshold: limit => `Critical threshold: <${limit} min recovery gap`,
        warningThreshold: limit => `Warning threshold: <${limit} min recovery gap`,
        longestRun: run => `Longest run without a break: ${run}`,
        runThreshold: limit => `Run threshold: ${limit}`,
        tailExcluded: 'Tail after the last event excluded',
      },
    },
    impossibleTransition: {
      criticalTitle: 'Impossible Transition',
      warningTitle: 'Risky Transition',
      critical: ({ day, gapMin, fromTitle, fromLocation, toTitle, toLocation }) =>
        gapMin < 0
          ? `“${fromTitle}” (${fromLocation}) and “${toTitle}” (${toLocation}) overlap on ${day}, in different places.`
          : `${day} leaves ${gapMin === 0 ? 'no time' : `only ${gapMin} min`} to get from “${fromTitle}” (${fromLocation}) to “${toTitle}” (${toLocation}).`,
      warning: ({ day, gapMin, fromTitle, toTitle }) =>
        gapMin < 0
          ? `“${fromTitle}” and “${toTitle}” overlap on ${day}.`
          : `${day} leaves ${gapMin === 0 ? 'no time' : `only ${gapMin} min`} between “${fromTitle}” and “${toTitle}”.`,
      evidence: {
        gap: min => `Time between events: ${min} min`,
        differentLocations: (from, to) => `Different physical locations: ${from} -> ${to}`,
        criticalThreshold: limit => `Critical threshold: <${limit} min between physical locations`,
        physicalLocation: 'At least one event has a physical location',
        warningThreshold: limit => `Warning threshold: <${limit} min between substantial events`,
      },
    },
    meetingSaturation: {
      title: 'Meeting Saturation',
      critical: ({ day, meetings }) =>
        `${day} has ${meetings} of meetings, which leaves almost no time for other work.`,
      warning: ({ day, meetings }) =>
        `${day} has ${meetings} of meetings, which leaves little time for other work.`,
      evidence: {
        total: meetings => `${meetings} total meeting time`,
        criticalThreshold: limit => `Critical threshold: >${limit} meetings`,
        warningThreshold: limit => `Warning threshold: >${limit} meetings`,
      },
    },
    lateDaySpill: {
      title: 'Late-Day Spill',
      critical: ({ day, eventTitle, endTime }) => `“${eventTitle}” ends at ${endTime} on ${day}.`,
      warning: ({ day, eventTitle, startTime, work }) =>
        `${day} has ${work} of work, and “${eventTitle}” only starts at ${startTime}.`,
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
      critical: ({ day, count, titles }) => `${day} has ${count} high-stakes events: ${list(titles)}.`,
      warning: ({ day, count, titles }) => `${day} has ${count} high-stakes events: ${list(titles)}.`,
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
        `${day} has ${free} free, but in pieces: ${shortGaps} of the gaps are under ${shortGapMin} min, too short to use.`,
      evidence: {
        totalFree: free => `${free} total apparent free time`,
        shortGaps: (count, shortGapMin) => `${count} gaps under ${shortGapMin} min`,
        usableGaps: (count, usableGapMin) => `${count} usable gaps of at least ${usableGapMin} min`,
      },
    },
    protectedWorkCollapse: {
      collapseTitle: "Focus Block Won't Survive",
      tooShortTitle: 'Focus Block Too Short',
      squeezedTitle: 'Focus Block Squeezed',
      collapse: ({ day, title, start, meetings }) =>
        `“${title}” at ${start} on ${day} comes after ${meetings} of meetings, so it is likely to slip.`,
      tooShort: ({ day, title, start, minutes }) =>
        `“${title}” at ${start} on ${day} is only ${minutes} min, too short for deep work.`,
      squeezed: ({ day, title, before, after }) =>
        `“${title}” on ${day} has ${Math.max(0, before)} min before it and ${Math.max(0, after)} min after, so any delay cuts into it.`,
      evidence: {
        block: (title, start) => `Focus block: "${title}" at ${start}`,
        meetingsBefore: meetings => `${meetings} of meetings before focus block`,
        criticalThreshold: limit => `Critical threshold: >=${limit} meetings before focus block`,
        duration: min => `Focus block duration: ${min} min`,
        shortThreshold: limit => `Warning threshold: <${limit} min focus block`,
        marginBefore: min => `Margin before: ${min} min`,
        marginAfter: min => `Margin after: ${min} min`,
        squeezedThreshold: limit => `Warning threshold: both margins <${limit} min`,
      },
    },
    deceptiveSafety: {
      title: 'Deceptive Safety',
      detail: ({ day, title, start }) =>
        `${day} has few meetings and time to focus, but almost nothing separates “${title}” at ${start} from what is around it. One delay would cut into it.`,
      evidence: {
        meetingTime: meetings => `${meetings} total meeting time`,
        focusBlocks: count => `${count} focus block(s) detected`,
        marginBefore: (title, margin) =>
          `"${title}" margin before: ${margin === null ? 'no neighbouring event' : `${margin} min`}`,
        marginAfter: (title, margin) =>
          `"${title}" margin after: ${margin === null ? 'no neighbouring event' : `${margin} min`}`,
      },
    },
    badWeekShape: {
      criticalTitle: 'Bad Week Shape',
      consecutiveTitle: 'Consecutive Heavy Days',
      noSlackTitle: 'No Slack Day',
      weekendTitle: 'Weekend Work',
      eveningsTitle: 'Working Evenings',
      critical: ({ days }) => `${countWord(days.length)} heavy days this week: ${join(days)}.`,
      consecutive: ({ first, second }) => `${first} and ${second} are both heavy, one after the other.`,
      noSlack: 'No day this week has half a day free.',
      weekend: ({ days, work }) =>
        `${work} of work is booked on ${join(days)}, so the week has no real weekend.`,
      evenings: ({ days }) => `Work runs into the evening on ${join(days)}.`,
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
        analyzedDays: count => `${count} analysed days`,
        everyDayAbove: limit => `Every analysed day has >${limit} scheduled work`,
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
    genericTitle: 'This event has a generic title. A specific name helps Lyra read your day more accurately.',
    buffer: (minutesBefore, suggestedMin) =>
      `Only ${minutesBefore} min before this, and it looks high-stakes. Add a ${suggestedMin}-min buffer?`,
    highStakesDescription:
      'This looks like a high-stakes event. A brief description helps Lyra give better context before it.',
    focusTooShort: (minutes, suggestedMin) =>
      `This focus block is only ${minutes} min, too short for deep work. Extend it to ${suggestedMin} min?`,
    collaborativeNoAttendees:
      'This looks like a team event but has no attendees. Adding them helps Lyra see how much of your week is shared work.',
    invitePrompt: 'Should someone else be in this?',
  },

  headlines: {
    overcommitment: day => `${day} is carrying too much.`,
    double_booking: day => `${day} has two things at the same time.`,
    fragmentation: day => `${day} is cut into too many pieces.`,
    insufficient_recovery: day => `${day} has no room to breathe.`,
    impossible_transition: day => `${day} leaves too little time between two events.`,
    meeting_saturation: day => `Meetings take over ${day}.`,
    late_day_spill: day => `${day} runs too late.`,
    stacked_stakes: day => `${day} asks for your best more than once.`,
    false_slack: day => `${day} looks free, but only in short gaps.`,
    protected_work_collapse: day => `${day}’s focus block is at risk.`,
    deceptive_safety: day => `${day} looks easy, but one delay would undo it.`,
    bad_week_shape: () => 'This week leaves little room to recover.',
  },

  fixes: {
    overcommitment: 'Move one event that can wait to next week, or drop it.',
    double_booking: 'Move one of them, or say you can’t be there.',
    fragmentation: 'Group the smaller events into one 30-min block, or move some to another day.',
    insufficient_recovery: 'Block a 45-min break in the middle of the day before something fills it.',
    impossible_transition: 'Add 30 min of travel buffer or move the second event.',
    meeting_saturation: 'Bring the day down to 3h of meetings. Move the rest, or settle them by message.',
    late_day_spill: 'Move or cancel the late event, so the day ends by 20:00.',
    stacked_stakes: 'Move at least one of these events to another day.',
    false_slack: 'Join the short gaps into one 90-min block and protect it.',
    protected_work_collapse: 'Move the focus block to a day with fewer meetings before it.',
    deceptive_safety: 'Leave at least 15 min free before and after each focus block.',
    bad_week_shape: 'Pick one day and bring it down to about 4h of work.',
  },

  immovableFixes: {
    overcommitment: 'These events are fixed. Take something else out of the day to make room.',
    fragmentation: 'These events are fixed. Group your flexible tasks around them instead.',
    insufficient_recovery: 'This event is fixed. Block a 30-min break elsewhere in the day before it fills.',
    impossible_transition:
      'Both events are fixed. Ask to leave the first one early, or to join the second one late.',
    meeting_saturation: 'These meetings are fixed. Settle everything else that day by message.',
    late_day_spill: 'This event is fixed. Start later or take a longer break earlier in the day.',
    stacked_stakes: 'These events are fixed. Book time to prepare before each one.',
    false_slack: 'The events are fixed. Join your own tasks into one 90-min block and protect it.',
    protected_work_collapse: 'The meetings around it are fixed. Move the focus block to a lighter day.',
    deceptive_safety: 'These events are fixed. Leave 15 min free before and after each focus block.',
    bad_week_shape: 'Most of these events are fixed. Drop one optional event to give the week some room.',
  },

  allClear: {
    headline: 'Your week looks manageable.',
    body: 'Lyra found nothing that needs your attention.',
    evidence: 'No unsuppressed scheduling risks detected',
    fix: 'Keep one focus block protected each day.',
  },

  structural: {
    optional: title => `You’re optional for “${title}”, so you can decline it.`,
    organizer: title => `You organise “${title}”, so you can move it to a better time.`,
    fixedMandatory: title =>
      `“${title}” is fixed and you’re expected there. Ask whether the time can change.`,
    keepPersonal: (personal, other) => `Keep “${personal}” and move “${other}”, so there is time to travel.`,
  },

  immovableButOptional: title => `“${title}” can’t move, but you’re optional, so you can decline it.`,
  unknownRule: { headline: day => `${day} has a problem.`, fix: 'Review and adjust.' },

  pending: {
    headline: (day, title) => `${day} breaks if you accept “${title}”.`,
    body: (title, hypotheticalBody) => `What if you accept “${title}”? ${hypotheticalBody}`,
    evidenceNotAccepted: title => `"${title}" — invite not yet accepted`,
    evidenceOptional: 'You are marked optional on this invite',
    fixOptional: (title, day) => `You’re optional. Decline “${title}” and ${day} holds.`,
    fixProposeNewTime: title => `Propose a new time for “${title}” before accepting.`,
    fixNegotiate: (title, day) =>
      `Ask for another time before accepting “${title}”. At this time, it breaks ${day}.`,
  },
}
