/**
 * Sample weeks for the playground. They mirror the golden weeks in
 * src/engine.evaluation.test.ts, with friendlier titles, plus a pending
 * invite and a quiet week.
 */
import type { CalendarEvent } from '@engine/rulesEngine'

const MON = '2026-06-01'
const TUE = '2026-06-02'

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
}

export const sampleWeeks: SampleWeek[] = [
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
]
