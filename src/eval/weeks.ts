/**
 * Week-level benchmark: for a whole week, what should Lyra say?
 *
 * The classifier corpus checks one title at a time. The product is the verdict
 * on the week, so this set checks that: speak or stay silent, and if it speaks,
 * is the primary insight about something a sensible reviewer would flag.
 *
 * Labels were written from the situation each week describes ("a meeting wall
 * with no lunch"), before running the engine on it, and list every rule family
 * a reviewer could defend as the headline. They are hand-written, not taken
 * from real calendars; see README.
 *
 * Event format: `HH:MM-HH:MM Title (attendees) {location}`. Attendees default
 * to 0 (solo), so a meeting must say how many people are in it.
 */

import type { RuleId } from '../types'

export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export const DATES: Record<Day, string> = {
  mon: '2026-06-01',
  tue: '2026-06-02',
  wed: '2026-06-03',
  thu: '2026-06-04',
  fri: '2026-06-05',
  sat: '2026-06-06',
  sun: '2026-06-07',
}

export type Expectation =
  /** Nothing needs attention: the right answer is silence. */
  | { speak: false }
  /** The headline should be one of `rules`, on `day` when given. */
  | { speak: true; rules: readonly RuleId[]; day?: Day }

export interface WeekCase {
  id: string
  /** The situation, in a sentence. Not shown to the engine. */
  situation: string
  days: Partial<Record<Day, readonly string[]>>
  expected: Expectation
}

const wall: RuleId[] = ['meeting_saturation', 'overcommitment', 'insufficient_recovery']

export const WEEKS: readonly WeekCase[] = [
  // ── Weeks where silence is right ──────────────────────────────────────────
  {
    id: 'quiet-1',
    situation: 'Three short meetings spread over the week.',
    days: {
      mon: ['10:00-10:30 1:1 with manager (2)'],
      wed: ['14:00-15:00 Team sync (4)'],
      fri: ['11:00-11:30 Project review (3)'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-balanced',
    situation: 'Two meetings a day with long gaps and a real focus block.',
    days: {
      mon: ['09:00-11:00 Deep work', '14:00-15:00 Team sync (5)'],
      tue: ['09:30-11:30 Deep work', '15:00-16:00 Design review (4)'],
      wed: ['09:00-11:00 Deep work', '13:30-14:30 Planning (6)'],
      thu: ['10:00-12:00 Deep work', '15:00-15:30 1:1 (2)'],
      fri: ['09:00-11:00 Deep work', '14:00-14:45 Retro (6)'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-empty',
    situation: 'No events at all.',
    days: {},
    expected: { speak: false },
  },
  {
    id: 'quiet-personal',
    situation: 'Only personal appointments.',
    days: {
      mon: ['07:00-08:00 Gym'],
      tue: ['12:30-13:30 Lunch with Ana (2)'],
      thu: ['16:00-17:00 Dentist'],
      fri: ['07:00-08:00 Gym'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-holiday',
    situation: 'A single all-day holiday.',
    days: { wed: ['00:00-24:00 Public holiday'] },
    expected: { speak: false },
  },
  {
    id: 'quiet-weekend',
    situation: 'One weekend errand and nothing during the week.',
    days: { sat: ['10:00-11:00 Dentist'] },
    expected: { speak: false },
  },
  {
    id: 'quiet-1on1s',
    situation: 'A manager with five 30-minute 1:1s spread across the week.',
    days: {
      mon: ['10:00-10:30 1:1 with Rui (2)'],
      tue: ['14:00-14:30 1:1 with Bia (2)'],
      wed: ['11:00-11:30 1:1 with Caio (2)'],
      thu: ['15:00-15:30 1:1 with Dani (2)'],
      fri: ['10:00-10:30 1:1 with Eli (2)'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-pt',
    situation: 'A light week with Portuguese titles.',
    days: {
      mon: ['10:00-11:00 Reunião de alinhamento (4)'],
      wed: ['09:30-11:30 Trabalho focado', '15:00-15:30 1:1 com a gestora (2)'],
      thu: ['14:00-15:00 Revisão de projeto (5)'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-focus-heavy',
    situation: 'Long focus blocks every day and a single meeting.',
    days: {
      mon: ['09:00-12:00 Focus time'],
      tue: ['09:00-12:00 Focus time'],
      wed: ['09:00-12:00 Focus time', '15:00-16:00 Team sync (5)'],
      thu: ['09:00-12:00 Focus time'],
      fri: ['09:00-12:00 Focus time'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-travel-with-time',
    situation: 'Two meetings in different places with an hour and a half between them.',
    days: { mon: ['09:00-10:00 Client review (3) {Pinheiros}', '11:30-12:30 Partner review (3) {Itaim}'] },
    expected: { speak: false },
  },
  {
    id: 'quiet-friday-dinner',
    situation: 'A social dinner on Friday evening and a normal workday.',
    days: { fri: ['10:00-11:00 Team sync (5)', '19:00-21:00 Dinner with friends (4)'] },
    expected: { speak: false },
  },
  {
    id: 'quiet-lunches',
    situation: 'One meeting a day, each with a lunch break.',
    days: {
      mon: ['10:00-11:00 Weekly planning (6)', '12:30-13:30 Lunch'],
      tue: ['11:00-12:00 Design sync (4)', '12:30-13:30 Lunch'],
      wed: ['14:00-15:00 Sprint demo (8)', '12:30-13:30 Lunch'],
      thu: ['10:30-11:30 Roadmap review (5)', '12:30-13:30 Lunch'],
    },
    expected: { speak: false },
  },
  {
    id: 'quiet-two-calls',
    situation: 'Two meetings on one day with a long break between them.',
    days: { tue: ['09:30-10:30 Standup and planning (6)', '14:30-15:30 Customer call (3)'] },
    expected: { speak: false },
  },

  // ── Weeks where Lyra should speak ─────────────────────────────────────────
  {
    id: 'wall-founder',
    situation: 'Monday is a wall of meetings from 8 to 5.',
    days: {
      mon: ['08:00-10:30 Strategy sync (3)', '11:30-14:00 Product review (4)', '15:00-17:00 Planning (3)'],
    },
    expected: { speak: true, rules: wall, day: 'mon' },
  },
  {
    id: 'wall-back-to-back',
    situation: 'Six meetings in a row with no break between 9 and 3.',
    days: {
      tue: [
        '09:00-10:00 Weekly sync (5)',
        '10:00-11:00 Design review (4)',
        '11:00-12:00 Planning (6)',
        '12:00-13:00 Customer call (3)',
        '13:00-14:00 Roadmap (5)',
        '14:00-15:00 Hiring debrief (4)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'tue' },
  },
  {
    id: 'no-lunch',
    situation: 'Four meetings from 11 to 3 with no lunch.',
    days: {
      wed: [
        '11:00-12:00 Team sync (5)',
        '12:00-13:00 Client call (3)',
        '13:00-14:00 Planning (4)',
        '14:00-15:00 Review (4)',
      ],
    },
    expected: { speak: true, rules: ['insufficient_recovery', ...wall], day: 'wed' },
  },
  {
    id: 'fragmented-day',
    situation: 'Seven short syncs through the day, each followed by a short gap.',
    days: {
      wed: [
        '09:00-09:25 Sync one (3)',
        '10:00-10:25 Sync two (3)',
        '11:00-11:25 Sync three (3)',
        '12:00-12:25 Sync four (3)',
        '13:00-13:25 Sync five (3)',
        '14:00-14:25 Sync six (3)',
        '15:00-15:25 Sync seven (3)',
      ],
    },
    expected: { speak: true, rules: ['fragmentation', 'false_slack'], day: 'wed' },
  },
  {
    id: 'focus-overrun',
    situation: 'A three-hour focus block with a meeting scheduled in the middle of it.',
    days: { thu: ['09:00-12:00 Focus block', '10:00-11:00 Status update (6)'] },
    expected: { speak: true, rules: ['protected_work_collapse', 'overcommitment'], day: 'thu' },
  },
  {
    id: 'travel-no-time',
    situation: 'Two in-person meetings in different neighbourhoods, five minutes apart.',
    days: { mon: ['09:00-10:00 Client review (3) {Pinheiros}', '10:05-11:00 Partner review (3) {Itaim}'] },
    expected: { speak: true, rules: ['impossible_transition'], day: 'mon' },
  },
  {
    id: 'travel-airport',
    situation: 'A meeting at the office, then a flight check-in ten minutes later at the airport.',
    days: { thu: ['08:00-09:00 Leadership sync (6) {Office}', '09:10-10:00 Flight check-in {Airport}'] },
    expected: { speak: true, rules: ['impossible_transition'], day: 'thu' },
  },
  {
    id: 'late-evening',
    situation: 'Work calls at 20:30 and 21:30 on Tuesday.',
    days: { tue: ['10:00-11:00 Team sync (5)', '20:30-21:30 Partner call (3)'] },
    expected: { speak: true, rules: ['late_day_spill', 'overcommitment'], day: 'tue' },
  },
  {
    id: 'late-friday',
    situation: 'Two work calls on Friday night after 9.',
    days: { fri: ['21:00-21:45 Overseas sync (4)', '21:45-22:30 Vendor call (3)'] },
    expected: { speak: true, rules: ['late_day_spill', 'overcommitment'], day: 'fri' },
  },
  {
    id: 'stacked-stakes',
    situation: 'A board meeting, an investor update and a quarterly review on the same day.',
    days: {
      wed: [
        '10:00-12:00 Board meeting (8)',
        '13:00-14:00 Investor update (6)',
        '15:00-16:30 Quarterly business review (8)',
      ],
    },
    expected: { speak: true, rules: ['stacked_stakes', ...wall], day: 'wed' },
  },
  {
    id: 'eleven-hours',
    situation: 'Thursday runs from 8 in the morning to 7 in the evening.',
    days: {
      thu: [
        '08:00-09:30 Ops review (5)',
        '10:00-11:30 Planning (4)',
        '12:00-13:30 Client workshop (6)',
        '14:00-16:00 Hiring panel (4)',
        '16:30-19:00 Board prep (3)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'thu' },
  },
  {
    id: 'calm-trap',
    situation: 'A focus block squeezed between two meetings with five minutes of margin each side.',
    days: { mon: ['09:00-10:00 Team sync (5)', '10:05-12:05 Focus block', '12:10-13:00 Customer call (3)'] },
    expected: {
      speak: true,
      rules: ['deceptive_safety', 'protected_work_collapse', 'false_slack', 'insufficient_recovery'],
      day: 'mon',
    },
  },
  {
    id: 'front-loaded',
    situation: 'Monday and Tuesday are packed with meetings; the rest of the week is empty.',
    days: {
      mon: [
        '09:00-10:30 Planning (6)',
        '10:30-12:00 Product review (5)',
        '13:00-14:30 Roadmap (6)',
        '14:30-16:00 Design review (5)',
      ],
      tue: [
        '09:00-10:30 Customer review (4)',
        '10:30-12:00 Hiring sync (5)',
        '13:00-14:30 Ops review (6)',
        '14:30-16:00 Planning (5)',
      ],
    },
    expected: { speak: true, rules: ['bad_week_shape', ...wall] },
  },
  {
    id: 'meeting-week',
    situation: 'Five hours of meetings every single day.',
    days: {
      mon: ['09:00-11:00 Planning (5)', '13:00-16:00 Workshop (6)'],
      tue: ['09:00-11:00 Product review (5)', '13:00-16:00 Customer workshop (6)'],
      wed: ['09:00-11:00 Design review (5)', '13:00-16:00 Roadmap workshop (6)'],
      thu: ['09:00-11:00 Ops review (5)', '13:00-16:00 Hiring loop (6)'],
      fri: ['09:00-11:00 Weekly review (5)', '13:00-16:00 Planning (6)'],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation', 'bad_week_shape', 'overcommitment', 'insufficient_recovery'],
    },
  },
  {
    id: 'double-booked',
    situation: 'Two meetings overlap by half an hour.',
    days: { wed: ['10:00-11:00 Design review (4)', '10:30-11:30 Customer call (3)'] },
    expected: {
      speak: true,
      rules: ['overcommitment', 'impossible_transition', 'insufficient_recovery'],
      day: 'wed',
    },
  },
  {
    id: 'one-on-one-chain',
    situation: 'Four consecutive 30-minute 1:1s with no gap.',
    days: {
      tue: [
        '09:00-09:30 1:1 with Rui (2)',
        '09:30-10:00 1:1 with Bia (2)',
        '10:00-10:30 1:1 with Caio (2)',
        '10:30-11:00 1:1 with Dani (2)',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery', 'fragmentation', 'meeting_saturation'],
      day: 'tue',
    },
  },
  {
    id: 'twenty-minute-gaps',
    situation: 'Five one-hour meetings separated only by twenty-minute gaps.',
    days: {
      thu: [
        '09:00-10:00 Sync (4)',
        '10:20-11:20 Review (4)',
        '11:40-12:40 Planning (5)',
        '13:00-14:00 Customer call (3)',
        '14:20-15:20 Demo (6)',
      ],
    },
    expected: {
      speak: true,
      rules: ['false_slack', 'fragmentation', 'insufficient_recovery', ...wall],
      day: 'thu',
    },
  },
  {
    id: 'interview-loop',
    situation: 'Five 45-minute candidate interviews in a row, then a debrief.',
    days: {
      fri: [
        '09:00-09:45 Candidate interview one (2)',
        '09:45-10:30 Candidate interview two (2)',
        '10:30-11:15 Candidate interview three (2)',
        '11:15-12:00 Candidate interview four (2)',
        '12:00-12:45 Candidate interview five (2)',
        '12:45-13:30 Hiring debrief (5)',
      ],
    },
    expected: { speak: true, rules: ['insufficient_recovery', ...wall], day: 'fri' },
  },
  {
    id: 'late-all-week',
    situation: 'Meetings run past 7 in the evening Monday to Thursday.',
    days: {
      mon: ['16:00-17:30 Planning (5)', '18:00-19:30 Partner sync (4)'],
      tue: ['16:00-17:30 Product review (5)', '18:00-19:30 Overseas sync (4)'],
      wed: ['16:00-17:30 Design review (5)', '18:00-19:30 Vendor sync (4)'],
      thu: ['16:00-17:30 Ops review (5)', '18:00-19:30 Customer sync (4)'],
    },
    expected: { speak: true, rules: ['late_day_spill', 'bad_week_shape', 'overcommitment'] },
  },
  {
    id: 'focus-eroded',
    situation: 'Every day has a focus block with a meeting dropped on top of it.',
    days: {
      mon: ['09:00-12:00 Deep work', '10:00-11:00 Status update (5)'],
      tue: ['09:00-12:00 Deep work', '10:30-11:30 Check-in (4)'],
      wed: ['09:00-12:00 Deep work', '09:30-10:30 Sync (5)'],
    },
    expected: { speak: true, rules: ['protected_work_collapse', 'overcommitment'] },
  },
  {
    id: 'wall-pt',
    situation: 'A Portuguese-language meeting wall on Tuesday.',
    days: {
      tue: [
        '08:30-10:30 Reunião de planejamento (5)',
        '10:30-12:30 Revisão com o cliente (4)',
        '13:30-15:30 Alinhamento de roadmap (6)',
        '15:30-17:30 Reunião de diretoria (5)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'tue' },
  },
  {
    id: 'two-heavy-days',
    situation: 'Two six-hour back-to-back days, three empty days.',
    days: {
      mon: ['09:00-12:00 Workshop (8)', '12:00-15:00 Planning (6)'],
      thu: ['09:00-12:00 Customer workshop (8)', '12:00-15:00 Roadmap (6)'],
    },
    expected: { speak: true, rules: ['meeting_saturation', 'bad_week_shape', ...wall] },
  },
  {
    id: 'standups-and-planning',
    situation: 'A tightly packed Wednesday: nine to five with only a 15-minute pause.',
    days: {
      wed: [
        '09:00-10:30 Sprint planning (8)',
        '10:30-12:00 Backlog grooming (6)',
        '12:15-14:00 Architecture review (5)',
        '14:00-15:30 Security review (5)',
        '15:30-17:00 Retro (8)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'wed' },
  },
] as const
