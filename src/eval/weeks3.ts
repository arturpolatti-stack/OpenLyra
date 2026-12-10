/**
 * Week benchmark, batch 3: written from the four product decisions taken after
 * batches 1 and 2 (see CHANGELOG), before any of them was implemented and without
 * running the engine on these weeks. It mixes weeks that test those decisions with
 * ordinary weeks, so a change meant for one situation is also checked for what it
 * might break elsewhere.
 *
 * The decisions, as labels:
 *   1. Back-to-back meetings only warn when the stretch without a pause is long
 *      (about three hours or more). A couple of meetings in a row on a light day is silence.
 *   2. More than two hours of work marked on a Saturday or Sunday is a week-shape warning.
 *   3. Work after 19:30 on three or more days is a week-shape warning; one or two evenings are not.
 *   4. A critical double booking is the headline, above the generic week-shape warning.
 *
 * Same format and caveats as `weeks.ts`.
 */

import type { RuleId } from '../types'
import type { WeekCase } from './weeks'

const wall: RuleId[] = ['meeting_saturation', 'overcommitment', 'insufficient_recovery']

export const WEEKS_3: readonly WeekCase[] = [
  // ── Silence is right ──────────────────────────────────────────────────────
  {
    id: 'c-quiet-pair',
    situation: 'Two one-hour meetings back to back in the morning and nothing else.',
    days: { mon: ['10:00-11:00 Planning (5)', '11:00-12:00 Customer sync (4)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-pair-pt',
    situation: 'Two back-to-back meetings on a Wednesday afternoon, in Portuguese.',
    days: { wed: ['14:00-15:00 Reunião de produto (5)', '15:00-16:00 Revisão de design (4)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-1on1-pair',
    situation: 'Two 30-minute 1:1s back to back and a free day.',
    days: { tue: ['11:00-11:30 1:1 with Rui (2)', '11:30-12:00 1:1 with Bia (2)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-one-evening',
    situation: 'A single 8pm call on Thursday after a light day.',
    days: { thu: ['10:00-11:00 Team sync (5)', '20:00-21:00 Asia sync (5)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-two-evenings',
    situation: 'An 8pm call on Monday and on Wednesday.',
    days: {
      mon: ['10:00-11:00 Planning (5)', '20:00-21:00 Asia sync (5)'],
      wed: ['10:00-11:00 Design review (4)', '20:00-21:00 Asia sync (5)'],
    },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-weekend-short',
    situation: 'One hour of work on a Saturday morning.',
    days: { tue: ['10:00-11:00 Team sync (5)'], sat: ['10:00-11:00 Quick sync (3)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-weekend-life',
    situation: 'A football match on Saturday and a family lunch on Sunday.',
    days: {
      wed: ['10:00-11:00 Planning (5)'],
      sat: ['09:00-13:00 Football match'],
      sun: ['12:00-15:00 Family lunch (8)'],
    },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-lunch-calls',
    situation: 'A morning sync, lunch, and an afternoon customer call.',
    days: { tue: ['10:00-11:00 Product sync (4)', '12:00-13:00 Lunch', '13:00-14:00 Customer call (3)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-demo-day',
    situation: 'Two hours of demo prep in the morning and the demo in the afternoon.',
    days: { fri: ['09:00-11:00 Demo prep', '14:00-15:00 Product demo (10)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-es',
    situation: 'A light week with Spanish titles.',
    days: { mon: ['10:00-11:00 Reunión de producto (5)'], wed: ['15:00-16:00 Llamada con cliente (3)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-early-and-late',
    situation: 'A breakfast with a client and a late-afternoon sync.',
    days: { wed: ['07:30-08:30 Breakfast with client (3)', '17:00-18:00 Team sync (5)'] },
    expected: { speak: false },
  },
  {
    id: 'c-quiet-spaced',
    situation: 'Three one-hour meetings with long gaps between them.',
    days: {
      thu: [
        '09:00-10:00 Standup and planning (6)',
        '11:30-12:30 Design review (4)',
        '14:30-15:30 Customer call (3)',
      ],
    },
    expected: { speak: false },
  },

  // ── Lyra should speak ─────────────────────────────────────────────────────
  {
    id: 'c-focus-three-days',
    situation: 'Three days where a meeting sits on top of the morning focus block.',
    days: {
      mon: ['09:00-12:00 Focus time', '09:30-10:30 Status call (5)'],
      wed: ['09:00-12:00 Focus time', '10:00-11:00 Check-in (4)'],
      thu: ['09:00-12:00 Focus time', '09:30-10:30 Sync (6)'],
    },
    expected: { speak: true, rules: ['protected_work_collapse', 'overcommitment'] },
  },
  {
    id: 'c-same-time',
    situation: 'Two meetings booked for exactly the same hour.',
    days: { tue: ['10:00-11:00 Product sync (4)', '10:00-11:00 Customer call (4)'] },
    expected: { speak: true, rules: ['overcommitment'], day: 'tue' },
  },
  {
    id: 'c-overlap-small',
    situation: 'Two meetings overlapping by fifteen minutes.',
    days: { wed: ['10:00-11:00 Product sync (4)', '10:45-11:45 Design review (4)'] },
    expected: { speak: true, rules: ['overcommitment'], day: 'wed' },
  },
  {
    id: 'c-nights-four',
    situation: 'An 8pm call on four evenings in a row.',
    days: {
      mon: ['10:00-11:00 Team sync (5)', '20:00-21:00 Asia sync (5)'],
      tue: ['10:00-11:00 Planning (5)', '20:00-21:00 Asia sync (5)'],
      wed: ['10:00-11:00 Design review (4)', '20:00-21:00 Asia sync (5)'],
      thu: ['10:00-11:00 Customer call (3)', '20:00-21:00 Asia sync (5)'],
    },
    expected: { speak: true, rules: ['bad_week_shape', 'late_day_spill'] },
  },
  {
    id: 'c-nights-three',
    situation: 'A call at quarter to eight on Monday, Wednesday and Friday evenings.',
    days: {
      mon: ['10:00-11:00 Team sync (5)', '19:45-20:45 Partner call (4)'],
      wed: ['10:00-11:00 Planning (5)', '19:45-20:45 Partner call (4)'],
      fri: ['10:00-11:00 Design review (4)', '19:45-20:45 Partner call (4)'],
    },
    expected: { speak: true, rules: ['bad_week_shape', 'late_day_spill'] },
  },
  {
    id: 'c-weekend-two-days',
    situation: 'A light week, but meetings on both Saturday and Sunday.',
    days: {
      tue: ['10:00-11:00 Team sync (5)'],
      thu: ['14:00-15:00 Planning (4)'],
      sat: ['10:00-13:00 Release session (6)'],
      sun: ['10:00-12:00 Incident review (5)'],
    },
    expected: { speak: true, rules: ['bad_week_shape'] },
  },
  {
    id: 'c-weekend-long',
    situation: 'Five hours of work on a Saturday.',
    days: { mon: ['10:00-11:00 Planning (5)'], sat: ['09:00-14:00 Hackathon (12)'] },
    expected: { speak: true, rules: ['bad_week_shape'] },
  },
  {
    id: 'c-long-stretch',
    situation: 'Four one-hour meetings in a row, with the afternoon free.',
    days: {
      wed: [
        '09:00-10:00 Sync (4)',
        '10:00-11:00 Review (4)',
        '11:00-12:00 Planning (5)',
        '12:00-13:00 Customer call (3)',
      ],
    },
    expected: { speak: true, rules: ['insufficient_recovery', ...wall], day: 'wed' },
  },
  {
    id: 'c-travel',
    situation: 'Two in-person meetings in different places, five minutes apart.',
    days: {
      thu: ['14:00-15:00 Supplier visit (3) {Warehouse}', '15:05-16:00 Bank meeting (2) {Downtown branch}'],
    },
    expected: { speak: true, rules: ['impossible_transition'], day: 'thu' },
  },
  {
    id: 'c-two-stakes',
    situation: 'A board meeting and an investor call on the same morning.',
    days: { mon: ['09:00-11:00 Board meeting (9)', '11:30-12:30 Investor call (5)'] },
    expected: { speak: true, rules: ['stacked_stakes', ...wall], day: 'mon' },
  },
  {
    id: 'c-prep-and-two-stakes',
    situation: 'Board prep, the board meeting and an investor update on one day.',
    days: {
      wed: ['08:00-09:00 Board prep', '10:00-12:00 Board meeting (9)', '14:00-15:00 Investor update (6)'],
    },
    expected: { speak: true, rules: ['stacked_stakes', ...wall], day: 'wed' },
  },
  {
    id: 'c-scattered-pt',
    situation: 'Eight short check-ins through the day, in Portuguese.',
    days: {
      tue: [
        '09:00-09:15 Alinhamento rápido um (3)',
        '09:45-10:00 Alinhamento rápido dois (3)',
        '10:30-10:45 Alinhamento rápido três (3)',
        '11:15-11:30 Alinhamento rápido quatro (3)',
        '12:00-12:15 Alinhamento rápido cinco (3)',
        '12:45-13:00 Alinhamento rápido seis (3)',
        '13:30-13:45 Alinhamento rápido sete (3)',
        '14:15-14:30 Alinhamento rápido oito (3)',
      ],
    },
    expected: { speak: true, rules: ['fragmentation', 'false_slack'], day: 'tue' },
  },
  {
    id: 'c-long-day',
    situation: 'A day from half past seven to half past six with six meetings.',
    days: {
      fri: [
        '07:30-09:00 Ops review (5)',
        '09:30-11:00 Planning (6)',
        '11:30-13:00 Client workshop (6)',
        '13:30-15:00 Roadmap (5)',
        '15:30-17:00 Hiring panel (4)',
        '17:00-18:30 Board prep (3)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'fri' },
  },
  {
    id: 'c-late-heavy',
    situation: 'A day of meetings followed by a board review call from half past eight to ten.',
    days: {
      wed: [
        '09:00-10:30 Planning (6)',
        '11:00-12:30 Customer review (4)',
        '13:30-15:00 Roadmap (6)',
        '15:30-17:00 Ops review (5)',
        '20:30-22:00 Board review call (6)',
      ],
    },
    expected: { speak: true, rules: ['late_day_spill', 'overcommitment', 'meeting_saturation'], day: 'wed' },
  },
  {
    id: 'c-meetings-all-week',
    situation: 'Five hours of meetings every day.',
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
    id: 'c-squeezed-focus',
    situation: 'A two-hour focus block with a meeting ending as it starts and another starting as it ends.',
    days: { thu: ['09:00-10:00 Team sync (5)', '10:00-12:00 Deep work', '12:00-13:00 Customer call (3)'] },
    expected: {
      speak: true,
      rules: ['protected_work_collapse', 'deceptive_safety', 'insufficient_recovery', 'false_slack'],
      day: 'thu',
    },
  },
  {
    id: 'c-lunch-hides-nothing',
    situation: 'Three hours of meetings, lunch, then four more hours of meetings with no breaks.',
    days: {
      mon: [
        '09:00-10:00 Sync (4)',
        '10:00-11:00 Review (4)',
        '11:00-12:00 Planning (5)',
        '12:00-13:00 Lunch',
        '13:00-14:00 Customer call (3)',
        '14:00-15:00 Design review (4)',
        '15:00-16:00 Roadmap (6)',
        '16:00-17:00 Ops review (5)',
      ],
    },
    expected: { speak: true, rules: wall, day: 'mon' },
  },
] as const
