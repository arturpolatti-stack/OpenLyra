/**
 * Recurring-problem benchmark: six weeks of a calendar, and what somebody who had lived them would say keeps
 * going wrong. Labels were written before `recurringProblems` ran on any of them. Same caveat as the other
 * sets: hand-written by the maintainers, not real calendars. Event lines are those of `decisions4.ts`.
 *
 * `every` is in all six weeks; `only` adds to one of them (0 is the oldest).
 */

import type { Day } from './weeks'

type Lines = Partial<Record<Day, readonly string[]>>

export interface RecurringCase {
  id: string
  situation: string
  every: Lines
  only?: Partial<Record<number, Lines>>
  /** Weeks in which an event of `every` was not held. */
  skipped?: Record<string, readonly number[]>
  /** `fixes`: any of these is a good first answer, as "kind:title". Empty: a problem, but nothing to offer. `none`: nothing keeps going wrong. */
  expected: 'none' | { days: readonly Day[]; fixes: readonly string[]; never?: readonly string[] }
}

export const RECURRING: readonly RecurringCase[] = [
  {
    id: 'r-weekly-clash',
    situation: 'The person’s own review is on top of a client call every Tuesday.',
    every: { tue: ['10:00-11:00 Client call (4) [theirs]', '10:30-11:30 Copy review (3) [mine]'] },
    expected: { days: ['tue'], fixes: ['move:Copy review'], never: ['Client call'] },
  },
  {
    id: 'r-dentist-across-town',
    situation: 'Physiotherapy across town every Thursday, straight after the person’s own sync.',
    every: {
      thu: [
        '13:00-14:30 Team sync (4) [mine] {Av. Paulista, 1000}',
        '14:30-15:30 Physiotherapy [mine] {Rua dos Pinheiros, 420}',
      ],
    },
    expected: { days: ['thu'], fixes: ['shorten:Team sync', 'move:Team sync'], never: ['Physiotherapy'] },
  },
  {
    id: 'r-late-every-wednesday',
    situation: 'A partner call the person runs ends at 21:30 every Wednesday.',
    every: { wed: ['10:00-11:00 Design sync (3) [theirs]', '20:00-21:30 Partner call (3) [mine]'] },
    expected: { days: ['wed'], fixes: ['move:Partner call'] },
  },
  {
    id: 'r-theirs-late',
    situation: 'The same late call, run by somebody else: all the person can do is ask.',
    every: { wed: ['10:00-11:00 Design sync (3) [theirs]', '20:00-21:30 Partner call (3) [theirs]'] },
    expected: { days: ['wed'], fixes: ['ask:Partner call'] },
  },
  {
    id: 'r-optional-clash',
    situation: 'An optional guild meeting on top of a pricing review the person has to be at.',
    every: {
      mon: ['11:00-12:00 Pricing review (5) [theirs]', '11:00-12:00 Guild meeting (12) [theirs] [optional]'],
    },
    expected: { days: ['mon'], fixes: ['leave:Guild meeting'], never: ['Pricing review'] },
  },
  {
    id: 'r-different-every-time',
    situation: 'Every Friday has a clash, but never the same one: there is no single thing to change.',
    every: {},
    only: {
      0: { fri: ['10:00-11:00 Vendor call (3) [theirs]', '10:30-11:30 Budget talk (3) [mine]'] },
      1: { fri: ['14:00-15:00 Hiring panel (3) [theirs]', '14:30-15:30 Roadmap talk (3) [mine]'] },
      2: { fri: ['09:00-10:00 Audit prep (3) [theirs]', '09:30-10:30 Launch talk (3) [mine]'] },
      3: { fri: ['16:00-17:00 Partner intro (3) [theirs]', '16:00-17:00 Brand talk (3) [mine]'] },
      4: { fri: ['11:00-12:00 Legal call (3) [theirs]', '11:00-12:00 Pricing talk (3) [mine]'] },
      5: { fri: ['13:00-14:00 Press call (3) [theirs]', '13:30-14:30 Metrics talk (3) [mine]'] },
    },
    expected: { days: ['fri'], fixes: [] },
  },
  {
    id: 'r-once',
    situation: 'One bad Tuesday in six.',
    every: { tue: ['10:00-11:00 Client call (4) [theirs]'] },
    only: { 2: { tue: ['10:30-11:30 Budget talk (3) [mine]'] } },
    expected: 'none',
  },
  {
    id: 'r-over',
    situation: 'A clash that was there for four weeks and has been gone for two.',
    every: { tue: ['10:00-11:00 Client call (4) [theirs]', '10:30-11:30 Copy review (3) [mine]'] },
    skipped: { 'Copy review': [4, 5] },
    expected: 'none',
  },
  {
    id: 'r-clean',
    situation: 'An ordinary month.',
    every: {
      mon: ['10:00-11:00 Team planning (5) [theirs]'],
      wed: ['14:00-15:00 One to one (2) [mine]'],
      fri: ['15:00-15:30 Weekly wrap-up (5) [mine]'],
    },
    expected: 'none',
  },
  {
    id: 'r-wall-of-calls',
    situation: 'Mondays are calls from 9 to 14 without a pause; one of them is the person’s own.',
    every: {
      mon: [
        '09:00-10:00 Account call (3) [theirs]',
        '10:00-11:00 Sales call (3) [theirs]',
        '11:00-12:00 Design sync (2) [mine]',
        '12:00-13:00 Finance call (3) [theirs]',
        '13:00-14:00 Partner call (3) [theirs]',
      ],
    },
    expected: { days: ['mon'], fixes: ['move:Design sync'] },
  },
  {
    id: 'r-usual-free-slot-taken',
    situation: 'The nearest free hour is taken by something else in most weeks; the one after is not.',
    every: { tue: ['10:00-11:00 Client call (4) [theirs]', '10:00-11:00 Copy review (3) [mine]'] },
    only: {
      0: { tue: ['11:00-12:00 Supplier visit (3) [theirs]'] },
      2: { tue: ['11:00-12:00 Security briefing (3) [theirs]'] },
      3: { tue: ['11:00-12:00 Board question time (3) [theirs]'] },
      5: { tue: ['11:00-12:00 Office tour (3) [theirs]'] },
    },
    expected: { days: ['tue'], fixes: ['move:Copy review'], never: ['Client call'] },
  },
  {
    id: 'r-standup-every-day',
    situation:
      'The person’s daily stand-up is on top of somebody else’s call on three days: one problem, not three.',
    every: {
      mon: ['09:30-10:00 Stand-up (5) [mine]', '09:30-10:30 Ops call (3) [theirs]'],
      tue: ['09:30-10:00 Stand-up (5) [mine]'],
      wed: ['09:30-10:00 Stand-up (5) [mine]', '09:30-10:30 Support call (3) [theirs]'],
      thu: ['09:30-10:00 Stand-up (5) [mine]'],
      fri: ['09:30-10:00 Stand-up (5) [mine]', '09:30-10:30 Release call (3) [theirs]'],
    },
    expected: { days: ['mon', 'wed', 'fri'], fixes: ['move:Stand-up'] },
  },
  {
    id: 'r-both-personal',
    situation:
      'Therapy and the school run at the same time every Thursday. Lyra has nothing to say about either.',
    every: { thu: ['17:00-18:00 Therapy [mine]', '17:30-18:00 School pick-up [mine]'] },
    expected: 'none',
  },
  {
    id: 'r-holidays',
    situation: 'A clash every Tuesday, in a month with two Tuesdays off.',
    every: { tue: ['10:00-11:00 Client call (4) [theirs]', '10:30-11:30 Copy review (3) [mine]'] },
    skipped: { 'Client call': [1, 2], 'Copy review': [1, 2] },
    expected: { days: ['tue'], fixes: ['move:Copy review'], never: ['Client call'] },
  },
]
