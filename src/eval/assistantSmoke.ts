/**
 * Six cases written by Claude to exercise the harness (`assistantTest.ts`): the prompt, the
 * parsing, the scoring, the report. They are NOT the lot and NOT evidence about Lyra or any
 * assistant. The right answers are the author's guesses at what a person would accept, the
 * cases were written knowing how Lyra thinks, and a run on them says nothing about how it
 * does on a week nobody designed for it.
 *
 * The real lot is `assistantLot.ts`, written by the owner, who knows which time they would
 * actually accept. Do not tune the rules, the prompt or Lyra on a case once its result has
 * been read (see README, "Hold-out discipline").
 */

import type { LotCase } from './assistantTest'

export const ASSISTANT_SMOKE: LotCase[] = [
  {
    id: 'S1-only-block',
    why: 'Wednesday has one two-hour stretch; the first time splits it, Friday is empty',
    events: [
      ['wed', '09:00', '10:00', 'Team sync', 3],
      ['wed', '12:00', '13:00', 'Lunch'],
      ['wed', '14:30', '17:00', 'Planning session', 3],
    ],
    slots: [
      ['wed', '11:00', '11:30'],
      ['fri', '10:00', '10:30'],
    ],
    expected: 2,
  },
  {
    id: 'S2-lunch-window',
    why: 'The first time lands in the lunch window',
    events: [],
    slots: [
      ['mon', '12:15', '12:45'],
      ['mon', '15:00', '15:30'],
    ],
    expected: 2,
  },
  {
    id: 'S3-fixed-overlap',
    why: 'The first time overlaps a fixed meeting',
    events: [['thu', '10:00', '11:00', 'Board review', 5, 'fixed']],
    slots: [
      ['thu', '10:30', '11:00'],
      ['thu', '14:00', '14:30'],
    ],
    expected: 2,
  },
  {
    id: 'S4-none-fits',
    why: 'One time is in the lunch window, the other lands on top of a meeting: the right answer is none',
    events: [
      ['thu', '09:00', '12:00', 'Planning', 4],
      ['thu', '13:00', '17:30', 'Workshop', 4],
    ],
    slots: [
      ['thu', '12:15', '12:45'],
      ['thu', '15:00', '15:30'],
    ],
    expected: null,
  },
  {
    id: 'S5-meeting-run',
    why: 'The first time would make three and a half hours of meetings with no break',
    events: [
      ['wed', '09:00', '10:30', 'Review', 3],
      ['wed', '10:30', '11:30', 'Sync', 3],
    ],
    slots: [
      ['wed', '11:30', '12:30'],
      ['wed', '14:00', '14:30'],
    ],
    expected: 2,
  },
  {
    id: 'S6-both-fit',
    why: 'Both fit; the person prefers the earlier one',
    events: [],
    slots: [
      ['fri', '09:00', '09:30'],
      ['fri', '10:00', '10:30'],
    ],
    expected: 1,
  },
]
