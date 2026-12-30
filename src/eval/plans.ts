/**
 * Week-plan benchmark: weeks with more than one thing wrong, and what a good plan has to achieve. Written with
 * the labels before running `planWeek` on any of them, and before its weights were tuned. Same caveat as the
 * other sets: hand-written by the maintainers, not real calendars. Event lines are those of `decisions4.ts`.
 *
 * Many plans can be right, so a label says what must be true at the end instead of listing plans:
 *   `clears`  days that must have no alert left ('week': none about the week as a whole)
 *   `most`    more changes than this would be asking too much
 *   `never`   events it must not touch
 */

import type { Day } from './weeks'

export interface PlanCase {
  id: string
  situation: string
  days: Partial<Record<Day, readonly string[]>>
  expected: { clears: ReadonlyArray<Day | 'week'>; most: number; never?: readonly string[] }
}

export const PLANS: readonly PlanCase[] = [
  {
    id: 'p-two-clashes',
    situation: 'Two double bookings on different days, each with one event the person runs.',
    days: {
      mon: ['10:00-11:00 Budget call (4) [theirs]', '10:00-11:00 Portfolio talk (2) [mine]'],
      wed: ['15:00-16:00 Vendor call (4) [theirs]', '15:00-16:00 Copy review (2) [mine]'],
    },
    expected: { clears: ['mon', 'wed'], most: 2, never: ['Budget call', 'Vendor call'] },
  },
  {
    id: 'p-clash-and-wall',
    situation: 'A clash with an optional invite on Tuesday, and four meetings in a row on Thursday.',
    days: {
      tue: ['11:00-12:00 Pricing review (5) [theirs]', '11:00-12:00 Guild meeting (12) [theirs] [optional]'],
      thu: [
        '09:00-10:00 Account call (3) [theirs]',
        '10:00-11:00 Design sync (2) [mine]',
        '11:00-12:00 Partner call (3) [theirs]',
        '12:00-13:00 Finance call (3) [theirs]',
      ],
    },
    expected: { clears: ['tue', 'thu'], most: 2, never: ['Pricing review', 'Account call'] },
  },
  {
    id: 'p-heavy-next-to-light',
    situation: 'Two days over eight hours of work and three light ones; the solo work can go anywhere.',
    days: {
      mon: [
        '09:00-11:00 Client workshop (5) [theirs]',
        '11:30-13:00 Write the proposal [mine]',
        '14:00-16:00 Hiring panel (4) [theirs]',
        '16:30-18:30 Cost analysis [mine]',
      ],
      thu: [
        '09:00-10:30 Partner review (4) [theirs]',
        '11:00-13:00 Migration plan [mine]',
        '14:00-15:30 Customer interviews (3) [theirs]',
        '16:00-18:30 Data analysis [mine]',
      ],
    },
    expected: {
      clears: ['mon', 'thu'],
      most: 3,
      never: ['Client workshop', 'Hiring panel', 'Partner review', 'Customer interviews'],
    },
  },
  {
    id: 'p-one-move-two-days',
    situation: 'Um conflito na terça e um dia cheio de reuniões: a mesma reunião própria causa os dois.',
    days: {
      tue: [
        '09:00-10:30 Comitê de crédito (5) [theirs]',
        '10:00-11:30 Reunião de produto (3) [mine]',
        '13:30-15:00 Reunião com fornecedor (3) [theirs]',
        '16:00-17:00 Reunião de orçamento (4) [theirs]',
      ],
    },
    expected: { clears: ['tue'], most: 1, never: ['Comitê de crédito', 'Reunião com fornecedor'] },
  },
  {
    id: 'p-late-and-clash',
    situation: 'A late solo session on Monday and a clash on Friday.',
    days: {
      mon: [
        '09:00-11:30 Product workshop (5) [theirs]',
        '13:30-17:30 Quarterly report [mine]',
        '20:30-22:00 Release notes [mine]',
      ],
      fri: ['14:00-15:00 Board call (5) [theirs]', '14:30-15:30 Team retro (4) [mine]'],
    },
    expected: { clears: ['mon', 'fri'], most: 2, never: ['Product workshop', 'Board call'] },
  },
  {
    id: 'p-weekend-and-clash',
    situation: 'Three hours of slides on a Saturday and a double booking on Wednesday.',
    days: {
      wed: ['09:30-10:30 Supplier call (3) [theirs]', '09:30-10:30 Coaching session (2) [mine]'],
      sat: ['09:00-12:00 Prepare the client presentation [mine]'],
    },
    expected: { clears: ['wed', 'sat', 'week'], most: 2, never: ['Supplier call'] },
  },
  {
    id: 'p-nothing-in-hand',
    situation: 'Two walls of large meetings run by others: there is no plan to make.',
    days: {
      tue: [
        '09:00-11:00 All hands (60) [theirs]',
        '11:00-13:00 Compliance training (40) [theirs]',
        '14:00-16:00 Division review (20) [theirs]',
      ],
      wed: ['09:00-11:00 Annual audit (12) [theirs]', '11:00-13:30 Audit follow-up (12) [theirs]'],
    },
    expected: { clears: [], most: 0 },
  },
  {
    id: 'p-one-of-two',
    situation: 'Wednesday can be fixed, Thursday cannot: the plan does the first and leaves the second.',
    days: {
      wed: ['13:00-14:00 Legal review (4) [theirs]', '13:00-14:00 Mentoring (2) [mine]'],
      thu: ['09:00-11:00 Annual audit (12) [theirs]', '11:00-13:30 Audit follow-up (12) [theirs]'],
    },
    expected: { clears: ['wed'], most: 1, never: ['Annual audit', 'Audit follow-up', 'Legal review'] },
  },
  {
    id: 'p-personal-in-the-middle',
    situation: 'The dentist sits inside a busy day, and another day has a clash. The dentist stays.',
    days: {
      tue: [
        '09:00-10:00 Client call (3) [theirs]',
        '10:00-11:00 Design sync (3) [mine]',
        '11:00-12:00 Dentist',
        '12:00-13:00 Contract call (3) [theirs]',
        '13:00-14:00 Roadmap sync (3) [mine]',
      ],
      fri: ['10:00-11:00 Investor call (3) [theirs]', '10:00-11:00 Bug triage (3) [mine]'],
    },
    expected: { clears: ['tue', 'fri'], most: 3, never: ['Dentist', 'Client call', 'Investor call'] },
  },
  {
    id: 'p-three-clashes',
    situation: 'Three double bookings in a week, one by an optional invite and one answered "maybe".',
    days: {
      mon: ['09:00-10:00 Sales review (5) [theirs]', '09:00-10:00 Book circle (15) [theirs] [optional]'],
      wed: ['11:00-12:00 Security review (5) [theirs]', '11:00-12:00 Vendor demo (6) [theirs] [maybe]'],
      thu: ['16:00-17:00 Budget call (4) [theirs]', '16:00-17:00 One to one with Bia (2) [mine]'],
    },
    expected: {
      clears: ['mon', 'wed', 'thu'],
      most: 3,
      never: ['Sales review', 'Security review', 'Budget call'],
    },
  },
  {
    id: 'p-many-meetings-light-week',
    situation:
      'Seven hours of meetings on Monday, three of them the person’s own, and an empty week after it.',
    days: {
      mon: [
        '09:00-11:00 Strategy workshop (4) [theirs]',
        '11:30-13:00 Portfolio review (2) [mine]',
        '14:00-16:00 Roadmap session (3) [mine]',
        '16:30-18:00 Research readout (3) [mine]',
      ],
    },
    expected: { clears: ['mon'], most: 2, never: ['Strategy workshop'] },
  },
  {
    id: 'p-small-things',
    situation: 'Five short check-ins on Tuesday, with a clear week around: worth one change, not three.',
    days: {
      tue: [
        '09:00-09:30 Check-in with Ana (2) [mine]',
        '10:30-11:00 Check-in with Rui (2) [mine]',
        '12:00-12:30 Check-in with Leo (2) [mine]',
        '14:00-14:30 Check-in with Eva (2) [mine]',
        '16:00-16:30 Check-in with Ivo (2) [mine]',
      ],
    },
    expected: { clears: ['tue'], most: 1 },
  },
  {
    id: 'p-big-group-warning',
    situation:
      'Five hours of meetings on a Wednesday that is otherwise fine; every one has many guests. Leave it.',
    days: {
      wed: [
        '09:30-11:30 Design guild (14) [mine]',
        '13:00-14:30 Partner summit prep (11) [mine]',
        '15:30-17:00 Regional sync (12) [mine]',
      ],
    },
    expected: { clears: [], most: 0 },
  },
  {
    id: 'p-across-town-and-late',
    situation: 'No time to cross town on Monday, and an evening report after a full Thursday.',
    days: {
      mon: [
        '10:00-11:00 Site visit (3) [mine] {Rua Augusta 100}',
        '11:00-12:00 Landlord meeting (2) [theirs] {Av. Paulista 900}',
      ],
      thu: [
        '09:00-12:00 Supplier negotiation (4) [theirs]',
        '13:30-17:00 Technical review (3) [theirs]',
        '20:00-22:00 Expense report [mine]',
      ],
    },
    expected: { clears: ['mon', 'thu'], most: 2, never: ['Landlord meeting', 'Supplier negotiation'] },
  },
  {
    id: 'p-domino',
    situation:
      'Tuesday is over the limit and the only light day has a clash of its own: both have to end well.',
    days: {
      mon: ['09:00-12:00 Client workshop (5) [theirs]', '13:00-17:00 Technical due diligence (5) [theirs]'],
      tue: [
        '09:00-11:00 Hiring panel (4) [theirs]',
        '11:30-13:00 Pricing model [mine]',
        '14:00-16:00 Partner workshop (5) [theirs]',
        '16:30-18:30 Contract draft [mine]',
      ],
      wed: ['09:00-10:00 Finance call (3) [theirs]', '09:00-10:00 Copy review (2) [mine]'],
      thu: ['09:00-12:00 User testing (4) [theirs]', '13:00-17:00 Design sprint (5) [theirs]'],
      fri: ['09:00-12:00 Quarter planning (6) [theirs]', '13:00-17:00 Budget session (5) [theirs]'],
    },
    expected: {
      clears: ['tue', 'wed'],
      most: 2,
      never: ['Hiring panel', 'Partner workshop', 'Finance call', 'Client workshop'],
    },
  },
  {
    id: 'p-evenings',
    situation: 'Três noites de trabalho próprio até tarde na mesma semana.',
    days: {
      mon: ['14:00-15:00 Reunião de vendas (4) [theirs]', '19:30-21:30 Relatório mensal [mine]'],
      tue: ['10:00-11:00 Reunião de equipe (5) [theirs]', '19:30-21:30 Análise de dados [mine]'],
      thu: ['10:00-11:00 Reunião com cliente (3) [theirs]', '19:30-21:30 Escrever a proposta [mine]'],
    },
    expected: { clears: ['mon', 'tue', 'thu', 'week'], most: 3 },
  },
  {
    id: 'p-decline-and-shorten',
    situation: 'A long run broken by a shorter meeting of one’s own, and an optional evening invite.',
    days: {
      tue: [
        '09:00-10:00 Standup and triage (6) [theirs]',
        '10:00-11:30 Design critique (3) [mine]',
        '11:30-12:30 Partner sync (4) [theirs]',
      ],
      wed: [
        '09:00-12:00 Product workshop (5) [theirs]',
        '13:30-17:00 Annual report [mine]',
        '20:00-21:30 Community meetup (30) [theirs] [optional]',
      ],
    },
    expected: {
      clears: ['tue', 'wed'],
      most: 2,
      never: ['Standup and triage', 'Partner sync', 'Product workshop'],
    },
  },
  {
    id: 'p-clear-week',
    situation: 'A normal week: nothing to plan.',
    days: {
      mon: ['10:00-11:00 Team sync (4) [theirs]', '14:00-16:00 Write the brief [mine]'],
      wed: ['11:00-12:00 One to one (2) [mine]'],
    },
    expected: { clears: [], most: 0 },
  },
]
