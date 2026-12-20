/**
 * Sample weeks for the playground. They mirror the golden weeks in
 * src/engine.evaluation.test.ts, with friendlier titles, plus a pending
 * invite and a quiet week.
 */
import type { CalendarEvent } from '@engine/rulesEngine'

const MON = '2026-06-01'
const TUE = '2026-06-02'
const WED = '2026-06-03'
const FRI = '2026-06-05'

let seq = 0

function ev(
  date: string,
  startTime: string,
  endTime: string,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id: `sample-${++seq}`,
    title: 'Work session',
    date,
    startTime,
    endTime,
    location: null,
    attendees: [],
    isAllDay: false,
    ...overrides,
  }
}

function meeting(
  date: string,
  startTime: string,
  endTime: string,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  return ev(date, startTime, endTime, {
    title: 'Strategy sync',
    attendees: ['a@co.com', 'b@co.com'],
    ...overrides,
  })
}

export interface SampleWeek {
  id: string
  label: string
  persona: string
  events: CalendarEvent[]
  /** Times the what-if panel starts with, when the week has a story to tell. */
  whatIf?: Array<{ date: string; startTime: string; endTime: string }>
}

const goldenSamples: SampleWeek[] = [
  {
    id: 'wall',
    label: 'Meeting wall',
    persona: 'Founder',
    events: [
      meeting(MON, '08:00', '10:30', { title: 'Investor update prep' }),
      meeting(MON, '11:30', '14:00', { title: 'Hiring loop' }),
      meeting(MON, '15:00', '17:00', { title: 'Board pre-read' }),
    ],
  },
  {
    id: 'focus',
    label: 'Focus after meetings',
    persona: 'Designer',
    events: [
      meeting(MON, '08:00', '12:00', { title: 'Design reviews' }),
      ev(MON, '12:00', '14:00', { title: 'Focus block' }),
    ],
  },
  {
    id: 'fragmented',
    label: 'Fragmented day',
    persona: 'Engineer',
    events: ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'].map((t, i) =>
      meeting(MON, t, t.replace(':00', ':25'), { title: `Sync ${i + 1}` }),
    ),
  },
  {
    id: 'calm',
    label: 'Deceptively calm',
    persona: 'Maker',
    events: [
      meeting(MON, '09:00', '10:00', { title: 'Standup and planning' }),
      ev(MON, '10:05', '12:05', { title: 'Focus block' }),
    ],
  },
  {
    id: 'travel',
    label: 'Across town',
    persona: 'Consultant',
    events: [
      meeting(MON, '09:00', '10:00', { title: 'Client review', location: 'Pinheiros' }),
      meeting(MON, '10:05', '11:00', { title: 'Partner review', location: 'Itaim' }),
    ],
  },
  {
    id: 'spill',
    label: 'Late-night spill',
    persona: 'Parent',
    events: [
      ev(MON, '09:00', '12:00', { title: 'Admin work' }),
      ev(MON, '13:00', '16:30', { title: 'Project work' }),
      ev(MON, '20:45', '21:00', { title: 'Admin catch-up' }),
    ],
  },
  {
    id: 'invite',
    label: 'Pending invite',
    persona: 'Consultant',
    events: [
      meeting(MON, '09:00', '10:00', { title: 'Client review', location: 'Pinheiros' }),
      meeting(MON, '10:05', '11:00', {
        title: 'Board pitch',
        location: 'Itaim',
        isPending: true,
        selfResponseStatus: 'needsAction',
        isOptional: true,
      }),
      meeting(TUE, '10:00', '11:00', { title: 'Weekly sync' }),
    ],
  },
  {
    id: 'quiet',
    label: 'Quiet week',
    persona: 'Anyone',
    events: [
      meeting(MON, '10:00', '11:00', { title: 'Weekly sync' }),
      ev(TUE, '09:00', '11:00', { title: 'Writing' }),
    ],
  },
  {
    id: 'block',
    label: 'One good block',
    persona: 'Engineer',
    events: [
      meeting(WED, '09:00', '10:00', { title: 'Team sync', attendees: ['a@co.com', 'b@co.com', 'c@co.com'] }),
      ev(WED, '12:00', '13:00', { title: 'Lunch' }),
      meeting(WED, '14:30', '17:00', {
        title: 'Planning session',
        attendees: ['a@co.com', 'b@co.com', 'c@co.com'],
      }),
      meeting(FRI, '14:00', '15:00', { title: 'Weekly review' }),
    ],
    // Wednesday has one two-hour stretch (10:00-12:00). The assistant asks for 11:00 there;
    // Friday morning is empty; 12:15 lands in the lunch window.
    whatIf: [
      { date: WED, startTime: '11:00', endTime: '11:30' },
      { date: FRI, startTime: '10:00', endTime: '10:30' },
      { date: WED, startTime: '12:15', endTime: '12:45' },
    ],
  },
]

const W1 = '2026-06-15'
const W2 = '2026-06-16'
const W3 = '2026-06-17'
const W4 = '2026-06-18'
const W5 = '2026-06-19'
const team = ['a@co.com', 'b@co.com', 'c@co.com', 'd@co.com']

/**
 * A whole working week, Monday to Friday, so the week view has five days to
 * draw. Its ids come after the golden samples', so theirs stay as they were.
 */
const fullWeek: SampleWeek = {
  id: 'full',
  label: 'A full week',
  persona: 'Product lead',
  events: [
    meeting(W1, '09:00', '09:30', { title: 'Standup' }),
    meeting(W1, '11:00', '12:00', { title: 'Design review' }),
    ev(W1, '14:00', '16:00', { title: 'Writing' }),
    meeting(W2, '09:30', '10:00', { title: '1:1 with Sam' }),
    meeting(W2, '13:00', '14:00', { title: 'Roadmap sync', attendees: team }),
    ev(W2, '15:00', '17:00', { title: 'Focus block' }),
    meeting(W3, '10:00', '11:00', { title: 'Hiring sync' }),
    meeting(W3, '13:00', '14:30', { title: 'Lunch with investor', location: 'Itaim' }),
    ev(W3, '15:00', '17:00', { title: 'Deep work' }),
    ev(W4, '08:00', '09:00', { title: 'Gym' }),
    meeting(W4, '11:00', '11:30', { title: '1:1 with Sam' }),
    meeting(W4, '12:30', '14:00', { title: 'Partner offsite', location: 'Vila Madalena' }),
    meeting(W4, '14:00', '15:00', { title: 'Quarterly review', location: 'Office', attendees: team }),
    ev(W4, '15:00', '16:00', { title: 'Recovery block' }),
    meeting(W5, '09:30', '09:45', { title: 'Standup' }),
    meeting(W5, '11:00', '12:00', { title: 'Weekly review' }),
    ev(W5, '14:00', '15:30', { title: 'Focus block' }),
  ],
}

export const sampleWeeks: SampleWeek[] = [fullWeek, ...goldenSamples]
