/**
 * Week benchmark, batch 2: written after batch 1 had been run, without running
 * the engine on any of these. Different situations, titles and shapes from
 * batch 1, including new variations on the themes where batch 1 failed (lunch
 * next to meetings, events overlapping a focus block), so a later fix can be
 * measured here and not only on the weeks it was found on.
 *
 * Same format and same caveats as `weeks.ts`.
 */

import type { RuleId } from '../types'
import type { WeekCase } from './weeks'

const wall: RuleId[] = ['meeting_saturation', 'overcommitment', 'insufficient_recovery']

export const WEEKS_2: readonly WeekCase[] = [
  // ── Silence is right ──────────────────────────────────────────────────────
  {
    id: 'b-quiet-light',
    situation: 'A short standup on Tuesday, a one-hour planning on Thursday, focus time on Wednesday.',
    days: {
      tue: ['09:30-09:45 Standup (6)'],
      wed: ['09:00-12:00 Focus time'],
      thu: ['10:00-11:00 Planning (5)'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-daily-standup',
    situation: 'A 15-minute standup every morning and two focus blocks, nothing else.',
    days: {
      mon: ['09:30-09:45 Daily standup (6)'],
      tue: ['09:30-09:45 Daily standup (6)', '10:30-12:30 Focus time'],
      wed: ['09:30-09:45 Daily standup (6)'],
      thu: ['09:30-09:45 Daily standup (6)', '10:30-12:30 Focus time'],
      fri: ['09:30-09:45 Daily standup (6)'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-school-run',
    situation: 'A school pick-up at 3pm every day and one morning meeting.',
    days: {
      mon: ['10:00-11:00 Team sync (5)', '15:00-15:45 School pick-up'],
      tue: ['10:00-11:00 Design review (4)', '15:00-15:45 School pick-up'],
      wed: ['10:00-11:00 Planning (6)', '15:00-15:45 School pick-up'],
      thu: ['10:00-11:00 Customer call (3)', '15:00-15:45 School pick-up'],
      fri: ['10:00-11:00 Weekly review (5)', '15:00-15:45 School pick-up'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-demo-prep',
    situation: 'A customer demo on Wednesday afternoon with the morning set aside to prepare.',
    days: { wed: ['10:00-12:00 Demo prep', '14:00-15:00 Customer demo (8)'] },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-team-lunch',
    situation: 'A long team lunch and one afternoon meeting.',
    days: { thu: ['12:00-13:30 Team lunch (8)', '15:00-16:00 Project sync (4)'] },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-almoco',
    situation: 'A Portuguese-language day with a morning meeting, lunch and an afternoon focus block.',
    days: { mon: ['10:00-11:00 Reunião semanal (6)', '12:00-13:00 Almoço', '14:00-15:30 Trabalho focado'] },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-two-then-free',
    situation: 'Two meetings back to back in the morning, then a free afternoon and lunch.',
    days: { tue: ['10:00-11:00 Planning (5)', '11:00-12:00 Design review (4)', '12:30-13:30 Lunch'] },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-evening-class',
    situation: 'A light workday and a yoga class in the evening.',
    days: { wed: ['10:00-11:00 Team sync (5)', '19:00-20:00 Yoga class'] },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-out-of-office',
    situation: 'Out of office all week.',
    days: {
      mon: ['00:00-24:00 Out of office'],
      tue: ['00:00-24:00 Out of office'],
      wed: ['00:00-24:00 Out of office'],
      thu: ['00:00-24:00 Out of office'],
      fri: ['00:00-24:00 Out of office'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-es',
    situation: 'A light week with Spanish titles.',
    days: {
      mon: ['10:00-11:00 Reunión de equipo (5)', '13:00-14:00 Almuerzo'],
      thu: ['16:00-17:00 Revisión con cliente (3)'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-sprint',
    situation: 'A normal sprint rhythm: planning on Monday, short standups, a retro on Friday.',
    days: {
      mon: ['10:00-11:30 Sprint planning (8)'],
      tue: ['09:45-10:00 Standup (8)'],
      wed: ['09:45-10:00 Standup (8)'],
      thu: ['09:45-10:00 Standup (8)'],
      fri: ['09:45-10:00 Standup (8)', '14:00-15:00 Retro (8)'],
    },
    expected: { speak: false },
  },
  {
    id: 'b-quiet-one-board',
    situation: 'A single board meeting, with the morning free to prepare.',
    days: { thu: ['09:00-11:00 Board prep', '15:00-17:00 Board meeting (9)'] },
    expected: { speak: false },
  },

  // ── Lyra should speak ─────────────────────────────────────────────────────
  {
    id: 'b-workshops',
    situation: 'Two three-hour workshops back to back with no lunch.',
    days: { thu: ['09:00-12:00 Product workshop (12)', '12:00-15:00 Strategy workshop (12)'] },
    expected: { speak: true, rules: wall, day: 'thu' },
  },
  {
    id: 'b-customer-calls',
    situation: 'Seven one-hour customer calls in a row, with only lunch between them.',
    days: {
      mon: [
        '09:00-10:00 Customer call one (3)',
        '10:00-11:00 Customer call two (3)',
        '11:00-12:00 Customer call three (3)',
        '12:00-13:00 Lunch',
        '13:00-14:00 Customer call four (3)',
        '14:00-15:00 Customer call five (3)',
        '15:00-16:00 Customer call six (3)',
        '16:00-17:00 Customer call seven (3)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'mon' },
  },
  {
    id: 'b-retro-on-focus',
    situation: 'A three-hour focus block on Friday afternoon with a retro scheduled inside it.',
    days: { fri: ['13:00-16:00 Deep work', '14:00-15:30 Team retro (8)'] },
    expected: { speak: true, rules: ['protected_work_collapse', 'overcommitment'], day: 'fri' },
  },
  {
    id: 'b-triple-booked',
    situation: 'Three meetings overlapping each other across the late morning.',
    days: {
      tue: ['10:00-11:00 Product sync (4)', '10:30-11:30 Customer call (4)', '11:00-12:00 Planning (4)'],
    },
    expected: { speak: true, rules: ['overcommitment'], day: 'tue' },
  },
  {
    id: 'b-travel-hq',
    situation: 'A meeting at headquarters ending at 11, then a customer visit elsewhere starting at 11:05.',
    days: { mon: ['10:00-11:00 Leadership sync (6) {HQ}', '11:05-12:00 Customer visit (3) {Customer site}'] },
    expected: { speak: true, rules: ['impossible_transition'], day: 'mon' },
  },
  {
    id: 'b-night-calls',
    situation: 'A one-hour call at 8pm on Monday, Tuesday and Wednesday after a normal day.',
    days: {
      mon: ['09:00-10:00 Team sync (5)', '20:00-21:00 Asia sync (5)'],
      tue: ['09:00-10:00 Planning (5)', '20:00-21:00 Asia sync (5)'],
      wed: ['09:00-10:00 Design review (4)', '20:00-21:00 Asia sync (5)'],
    },
    expected: { speak: true, rules: ['late_day_spill', 'bad_week_shape', 'overcommitment'] },
  },
  {
    id: 'b-late-webinar',
    situation: 'A full day of meetings followed by a webinar from 9pm.',
    days: {
      wed: [
        '09:00-10:30 Planning (6)',
        '11:00-12:30 Customer review (4)',
        '13:30-15:00 Roadmap (6)',
        '15:30-17:00 Ops review (5)',
        '21:00-22:00 Community webinar (40)',
      ],
    },
    expected: { speak: true, rules: ['late_day_spill', 'overcommitment', 'meeting_saturation'], day: 'wed' },
  },
  {
    id: 'b-stakes-pt',
    situation: 'A board meeting and an investor presentation on the same day, in Portuguese.',
    days: { thu: ['09:00-11:00 Reunião de diretoria (9)', '13:00-14:30 Apresentação para investidores (7)'] },
    expected: { speak: true, rules: ['stacked_stakes', ...wall], day: 'thu' },
  },
  {
    id: 'b-quarter-hours',
    situation: 'Eight fifteen-minute calls, one every forty-five minutes.',
    days: {
      tue: [
        '09:00-09:15 Check-in one (3)',
        '09:45-10:00 Check-in two (3)',
        '10:30-10:45 Check-in three (3)',
        '11:15-11:30 Check-in four (3)',
        '12:00-12:15 Check-in five (3)',
        '12:45-13:00 Check-in six (3)',
        '13:30-13:45 Check-in seven (3)',
        '14:15-14:30 Check-in eight (3)',
      ],
    },
    expected: { speak: true, rules: ['fragmentation', 'false_slack'], day: 'tue' },
  },
  {
    id: 'b-half-hours',
    situation: 'Five half-hour meetings, each followed by a half-hour gap.',
    days: {
      wed: [
        '09:00-09:30 Sync one (3)',
        '10:00-10:30 Sync two (3)',
        '11:00-11:30 Sync three (3)',
        '12:00-12:30 Sync four (3)',
        '13:00-13:30 Sync five (3)',
      ],
    },
    expected: { speak: true, rules: ['fragmentation', 'false_slack', 'insufficient_recovery'], day: 'wed' },
  },
  {
    id: 'b-focus-overlap-start',
    situation: 'Three afternoon focus blocks, each starting at the same time as a meeting.',
    days: {
      mon: ['14:00-17:00 Focus time', '14:00-15:00 Status call (5)'],
      wed: ['14:00-17:00 Focus time', '14:00-15:00 Check-in (4)'],
      fri: ['14:00-17:00 Focus time', '14:00-15:00 Weekly review (6)'],
    },
    expected: { speak: true, rules: ['protected_work_collapse', 'overcommitment'] },
  },
  {
    id: 'b-back-loaded',
    situation: 'Light Monday to Wednesday, then Thursday and Friday packed with meetings.',
    days: {
      mon: ['10:00-10:30 1:1 (2)'],
      tue: ['14:00-15:00 Sync (4)'],
      wed: ['11:00-11:30 Check-in (3)'],
      thu: [
        '09:00-11:00 Planning (6)',
        '11:00-13:00 Customer workshop (8)',
        '14:00-16:00 Roadmap (6)',
        '16:00-17:00 Review (5)',
      ],
      fri: ['09:00-11:00 Hiring loop (4)', '11:00-13:00 Ops review (6)', '14:00-16:00 Planning (6)'],
    },
    expected: { speak: true, rules: ['bad_week_shape', ...wall] },
  },
  {
    id: 'b-weekend-work',
    situation: 'A light week, but meetings on both Saturday and Sunday.',
    days: {
      tue: ['10:00-11:00 Team sync (5)'],
      thu: ['14:00-15:00 Planning (4)'],
      sat: ['09:00-13:00 Release working session (6)'],
      sun: ['10:00-12:00 Incident review (5)'],
    },
    expected: { speak: true, rules: ['bad_week_shape', 'overcommitment', 'late_day_spill'] },
  },
  {
    id: 'b-onsite-marathon',
    situation: 'A customer onsite from 8 to noon followed by training until 6 with no break.',
    days: { wed: ['08:00-12:00 Customer onsite (6)', '12:00-18:00 Training (15)'] },
    expected: { speak: true, rules: ['insufficient_recovery', ...wall], day: 'wed' },
  },
  {
    id: 'b-entrevistas',
    situation: 'Four back-to-back candidate interviews and a debrief, in Portuguese.',
    days: {
      fri: [
        '09:00-09:45 Entrevista com candidato um (2)',
        '09:45-10:30 Entrevista com candidato dois (2)',
        '10:30-11:15 Entrevista com candidato três (2)',
        '11:15-12:00 Entrevista com candidato quatro (2)',
        '12:00-12:45 Debrief de contratação (5)',
      ],
    },
    expected: { speak: true, rules: ['insufficient_recovery', ...wall], day: 'fri' },
  },
  {
    id: 'b-four-long',
    situation: 'Four two-hour meetings with only fifteen minutes between them.',
    days: {
      mon: [
        '09:00-11:00 Planning (5)',
        '11:15-13:15 Customer workshop (6)',
        '13:30-15:30 Roadmap (5)',
        '15:45-17:45 Ops review (6)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'mon' },
  },
] as const
