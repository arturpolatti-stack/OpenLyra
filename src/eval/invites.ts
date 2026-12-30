/**
 * Invite benchmark: one unanswered invite in a week, and the answers a sensible assistant could defend.
 * Written with the labels before running `decideInvite` on any of them. Same caveat as the other sets:
 * hand-written by the maintainers, not real calendars. The invite is the event marked [invite].
 */

import type { InviteAnswer } from '../decideInvite'
import type { Day } from './weeks'

export interface InviteCase {
  id: string
  situation: string
  days: Partial<Record<Day, readonly string[]>>
  accept: readonly InviteAnswer[]
  /** For `make_room`: what gives way. */
  room?: readonly string[]
}

export const INVITES: readonly InviteCase[] = [
  {
    id: 'i-free-morning',
    situation: 'A one to one on a day with one other meeting.',
    days: { tue: ['10:00-10:45 Career chat (2) [theirs] [invite]', '15:00-16:00 Team sync (5) [theirs]'] },
    accept: ['accept'],
  },
  {
    id: 'i-optional-over-meeting',
    situation: 'An optional demo on top of a customer call.',
    days: {
      wed: [
        '11:00-12:00 Customer call (3) [theirs]',
        '11:00-12:00 Tooling demo (9) [theirs] [optional] [invite]',
      ],
    },
    accept: ['decline'],
  },
  {
    id: 'i-over-own-solo-block',
    situation: 'A client asks for the hour the person set aside for expenses.',
    days: {
      thu: [
        '14:30-15:30 Expense report [mine]',
        '14:30-15:30 Renewal call with client (3) [theirs] [invite]',
      ],
    },
    accept: ['make_room'],
    room: ['Expense report'],
  },
  {
    id: 'i-over-big-own-meeting',
    situation:
      'A one to one invite on top of a meeting of seven the person runs: easier to ask than to move seven.',
    days: {
      thu: ['10:00-11:00 Quarter planning (7) [mine]', '10:00-10:30 Quick question (2) [theirs] [invite]'],
    },
    accept: ['propose'],
  },
  {
    id: 'i-over-someone-elses',
    situation: 'Two meetings run by others at the same hour; the new one has four people.',
    days: {
      mon: ['15:00-16:00 Budget review (5) [theirs]', '15:00-16:00 Vendor intro (4) [theirs] [invite]'],
    },
    accept: ['propose'],
  },
  {
    id: 'i-town-hall-on-full-day',
    situation: 'A town hall for sixty at the end of a day with six hours of meetings.',
    days: {
      tue: [
        '09:00-11:00 Client workshop (5) [theirs]',
        '11:30-13:00 Hiring panel (4) [theirs]',
        '14:00-16:00 Roadmap session (6) [theirs]',
        '16:30-17:30 Town hall (60) [theirs] [invite]',
      ],
    },
    accept: ['decline'],
  },
  {
    id: 'i-on-the-dentist',
    situation: 'A three-person call at the time of the dentist. The dentist stays.',
    days: { wed: ['14:00-15:00 Dentist', '14:00-15:00 Project kickoff (3) [theirs] [invite]'] },
    accept: ['propose'],
  },
  {
    id: 'i-late-evening',
    situation: 'Um convite para as oito da noite, depois de um dia cheio.',
    days: {
      mon: [
        '09:00-12:00 Oficina de produto (5) [theirs]',
        '13:30-17:30 Relatório trimestral [mine]',
        '20:00-21:30 Reunião com investidor (3) [theirs] [invite]',
      ],
    },
    accept: ['propose'],
  },
  {
    id: 'i-fourth-in-a-row',
    situation:
      'Three meetings in a row, and an invite that makes it four. The middle one is the person’s own, with one other person.',
    days: {
      thu: [
        '09:00-10:00 Account call (3) [theirs]',
        '10:00-11:00 Design sync (2) [mine]',
        '11:00-12:00 Partner call (3) [theirs]',
        '12:00-13:00 Finance call (5) [theirs] [invite]',
      ],
    },
    accept: ['make_room', 'propose'],
    room: ['Design sync'],
  },
  {
    id: 'i-cuts-the-last-focus',
    situation: 'The only two free hours in a row of the day would go to a call of three.',
    days: {
      tue: [
        '09:00-10:00 Stand-up and triage (6) [theirs]',
        '13:00-14:00 Partner sync (4) [theirs]',
        '15:00-16:30 Interviews (3) [theirs]',
        '10:30-11:30 Vendor call (3) [theirs] [invite]',
      ],
    },
    accept: ['propose'],
  },
  {
    id: 'i-big-company-meeting-no-room',
    situation:
      'A review with ten people overlaps a fixed audit with twelve: the person cannot be there, and ten people will not move.',
    days: {
      wed: ['09:00-11:00 Annual audit (12) [theirs]', '10:00-11:00 Division review (10) [theirs] [invite]'],
    },
    accept: ['decline', 'your_call'],
  },
  {
    id: 'i-fifth-hour',
    situation: 'Um convite leva o dia a cinco horas de reunião; há uma reunião própria com uma pessoa.',
    days: {
      wed: [
        '09:00-10:30 Reunião de vendas (4) [theirs]',
        '11:00-12:00 Reunião de alinhamento (2) [mine]',
        '14:00-15:15 Reunião de produto (5) [theirs]',
        '16:00-17:15 Reunião com fornecedor (3) [theirs] [invite]',
      ],
    },
    accept: ['make_room', 'propose'],
    room: ['Reunião de alinhamento'],
  },
  {
    id: 'i-lunch-hour',
    situation: 'A call across the person’s lunch hour.',
    days: { fri: ['12:00-13:00 Campaign call (4) [theirs] [invite]', '15:00-16:00 Team sync (5) [theirs]'] },
    accept: ['propose'],
  },
  {
    id: 'i-optional-that-fits',
    situation: 'An optional talk on a free afternoon: no reason to say no.',
    days: {
      fri: ['10:00-11:00 Team sync (5) [theirs]', '15:00-16:00 Design talk (9) [theirs] [optional] [invite]'],
    },
    accept: ['accept'],
  },
  {
    id: 'i-across-town',
    situation: 'An invite across town that starts as the person’s own meeting ends.',
    days: {
      mon: [
        '10:00-11:00 Site walk-through (3) [mine] {Rua Augusta 100}',
        '11:00-12:00 Landlord meeting (2) [theirs] [invite] {Av. Paulista 900}',
      ],
    },
    accept: ['make_room', 'propose'],
    room: ['Site walk-through'],
  },
  {
    id: 'i-full-week',
    situation: 'Every day is full of other people’s meetings: no other time to offer, and nothing to move.',
    days: Object.fromEntries(
      (['mon', 'tue', 'wed', 'thu', 'fri'] as const).map(d => [
        d,
        [
          '09:00-11:00 Client delivery (5) [theirs]',
          '11:30-13:30 Technical review (5) [theirs]',
          '14:00-16:00 Programme board (5) [theirs]',
          '16:30-18:00 Steering group (5) [theirs]',
          ...(d === 'wed' ? ['16:30-17:30 Legal check-in (4) [theirs] [invite]'] : []),
        ],
      ]),
    ),
    accept: ['your_call', 'decline'],
  },
]
