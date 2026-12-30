/**
 * Decision benchmark, second set: 24 weeks written after `decide` was tuned on `decisions4.ts`, with other
 * titles and shapes, and labelled before running the engine on any of them. The first run is the number
 * that counts (see README); after that it is a regression set like the others.
 */

import type { Accepted, DecisionCase } from './decisions4'

const both = (a: Accepted, b: Accepted) => `${a} + ${b}` as Accepted

export const DECISIONS_5: readonly DecisionCase[] = [
  {
    id: 'e-optional-late',
    situation: 'Um dia cheio que termina com um convite opcional às nove da noite.',
    days: {
      mon: [
        '09:00-12:00 Oficina de produto (5) [theirs]',
        '14:00-17:30 Relatório trimestral [mine]',
        '20:00-21:30 Encontro da comunidade (15) [theirs] [optional]',
      ],
    },
    expected: {
      speak: true,
      rules: ['late_day_spill', 'overcommitment', 'meeting_saturation'],
      accept: ['decline:Encontro da comunidade'],
    },
  },
  {
    id: 'e-own-is-the-long-one',
    situation: 'Three meetings back to back, two hours in the middle run by the person.',
    days: {
      thu: [
        '09:00-10:00 Account handover (3) [theirs]',
        '10:00-12:00 Prototype walkthrough (3) [mine]',
        '12:00-13:00 Supplier call (3) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery'],
      accept: ['move:Prototype walkthrough', 'shorten:Prototype walkthrough'],
      never: ['Account handover', 'Supplier call'],
    },
  },
  {
    id: 'e-maybe-in-the-way',
    situation: 'Five hours of meetings, one answered "maybe".',
    days: {
      wed: [
        '09:30-11:00 Tender evaluation (5) [theirs]',
        '11:30-13:00 Partner forum (6) [theirs] [maybe]',
        '14:30-16:30 Recruitment panel (4) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: ['decline:Partner forum'],
      never: ['Recruitment panel'],
    },
  },
  {
    id: 'e-solo-on-top',
    situation: 'A solo block the person put on top of a meeting they accepted.',
    days: { fri: ['10:00-11:00 Tax briefing (6) [theirs]', '10:00-12:00 Deep work: thesis [mine]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['move:Deep work: thesis', 'shorten:Deep work: thesis'],
      never: ['Tax briefing'],
    },
  },
  {
    id: 'e-clash-with-school',
    situation: 'A one-hour call of the person’s own runs into the school pick-up.',
    days: {
      tue: [
        '15:00-16:00 Vendor demo (3) [mine] {Rua Oscar Freire 10}',
        '16:00-16:45 School pick-up {Rua Harmonia 300}',
      ],
    },
    expected: {
      speak: true,
      rules: ['impossible_transition'],
      accept: ['move:Vendor demo', 'shorten:Vendor demo'],
      never: ['School pick-up'],
    },
  },
  {
    id: 'e-two-calls-same-time-theirs',
    situation: 'Two calls run by other people at the same time, neither optional.',
    days: { mon: ['11:00-12:00 Call with Marta (2) [theirs]', '11:00-12:00 All-hands (40) [theirs]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['ask:Call with Marta'],
      never: ['All-hands'],
    },
  },
  {
    id: 'e-weekend-interviews',
    situation: 'Four hours of interviews the person booked on Sunday.',
    days: {
      tue: ['10:00-11:00 Weekly sync (4) [theirs]'],
      sun: [
        '09:00-11:00 Candidate interviews (3) [mine]',
        '14:00-16:00 Interview debrief meeting (3) [mine]',
      ],
    },
    expected: {
      speak: true,
      rules: ['bad_week_shape'],
      accept: [
        'move:Candidate interviews',
        'move:Interview debrief meeting',
        both('move:Candidate interviews', 'move:Interview debrief meeting'),
      ],
    },
  },
  {
    id: 'e-four-nights-one-own',
    situation: 'Three late calls; the Friday one is a review the person runs with one colleague.',
    days: {
      tue: ['19:30-20:30 Seoul call (5) [theirs]'],
      wed: ['19:30-20:30 Seoul sync (5) [theirs]'],
      fri: ['19:00-20:00 Budget review with Leo (2) [mine]'],
    },
    expected: {
      speak: true,
      rules: ['bad_week_shape'],
      accept: ['move:Budget review with Leo'],
      never: ['Seoul call', 'Seoul sync'],
    },
  },
  {
    id: 'e-two-own-meetings',
    situation: 'Seven and a half hours of meetings, three of them the person’s own.',
    days: {
      wed: [
        '08:30-10:30 Curriculum meeting (3) [mine]',
        '11:00-13:00 Regional council (11) [theirs]',
        '14:00-15:30 Supervision (3) [mine]',
        '16:00-18:00 Funding hearing (10) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: [both('move:Curriculum meeting', 'move:Supervision')],
      never: ['Regional council', 'Funding hearing'],
    },
  },
  {
    id: 'e-optional-first',
    situation: 'Six hours of meetings; dropping the optional one is not enough, one more has to go.',
    days: {
      thu: [
        '09:00-10:00 Design guild (12) [theirs] [optional]',
        '10:30-12:30 Discovery workshop (6) [mine]',
        '13:30-15:30 Service blueprint session (4) [theirs]',
        '16:00-17:00 Handover meeting (3) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: ['move:Discovery workshop', both('decline:Design guild', 'move:Discovery workshop')],
      never: ['Service blueprint session', 'Handover meeting'],
    },
  },
  {
    id: 'e-fixed-day',
    situation: 'A trial day with three fixed hearings and nothing the person can change.',
    days: {
      tue: [
        '09:00-11:00 Public hearing (30) [theirs]',
        '11:00-13:00 Expert testimony (12) [theirs]',
        '14:00-17:00 Closing session (30) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation', 'insufficient_recovery', 'stacked_stakes'],
      accept: [],
    },
  },
  {
    id: 'e-morning-marathon',
    situation: 'Quatro atendimentos seguidos das oito às doze e meia, e a tarde com um só.',
    days: {
      fri: [
        '08:00-09:00 Atendimento Paula (3) [theirs]',
        '09:00-10:30 Supervisão de casos (3) [mine]',
        '10:30-11:30 Atendimento família (4) [theirs]',
        '11:30-12:30 Reunião da equipe (5) [theirs]',
        '15:00-15:30 Ligação rápida (3) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery', 'meeting_saturation', 'fragmentation'],
      accept: ['move:Supervisão de casos', 'shorten:Supervisão de casos'],
      never: ['Reunião da equipe'],
    },
  },
  {
    id: 'e-focus-squeezed',
    situation: 'A focus block glued to the person’s own one-to-one.',
    days: {
      mon: [
        '10:00-10:30 1:1 with Teo (2) [mine]',
        '10:30-12:30 Focus: grant application [mine]',
        '14:00-15:00 Lab meeting (6) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['deceptive_safety'],
      accept: ['move:1:1 with Teo', 'move:Focus: grant application', 'shorten:1:1 with Teo'],
      never: ['Lab meeting'],
    },
  },
  {
    id: 'e-long-work-day',
    situation: 'Nine and a half hours: writing, one meeting and two more blocks of the person’s own.',
    days: {
      thu: [
        '08:00-11:00 Write the report [mine]',
        '11:30-12:30 Editor call (2) [theirs]',
        '13:30-16:30 Research archive [mine]',
        '17:00-19:30 Draft slides [mine]',
      ],
    },
    expected: {
      speak: true,
      rules: ['overcommitment', 'insufficient_recovery'],
      accept: ['move:Write the report', 'move:Research archive', 'move:Draft slides'],
      never: ['Editor call'],
    },
  },
  {
    id: 'e-flight-stays',
    situation: 'The person’s own meeting ends as the flight leaves.',
    days: {
      wed: [
        '13:00-15:00 Contract signing (3) [mine] {Av. Faria Lima 2000}',
        '15:00-16:30 Flight to Recife {Aeroporto de Congonhas}',
      ],
    },
    expected: {
      speak: true,
      rules: ['impossible_transition', 'stacked_stakes'],
      accept: ['move:Contract signing', 'shorten:Contract signing'],
      never: ['Flight to Recife'],
    },
  },
  {
    id: 'e-eight-touchpoints',
    situation: 'Eight short touchpoints; three optional.',
    days: {
      tue: ['09:00', '10:00', '11:00', '12:00', '13:30', '14:30', '15:30', '16:30'].map(
        (t, i) =>
          `${t}-${t.slice(0, 3)}${t.endsWith('30') ? '50' : '20'} Touchpoint ${i + 1} (3) [theirs]${i % 3 === 1 ? ' [optional]' : ''}`,
      ),
    },
    expected: {
      speak: true,
      rules: ['fragmentation'],
      accept: [
        'decline:Touchpoint 2',
        'decline:Touchpoint 5',
        'decline:Touchpoint 8',
        both('decline:Touchpoint 2', 'decline:Touchpoint 5'),
        both('decline:Touchpoint 2', 'decline:Touchpoint 8'),
        both('decline:Touchpoint 5', 'decline:Touchpoint 8'),
      ],
    },
  },
  // ── Silence is right ──────────────────────────────────────────────────────
  {
    id: 'e-quiet-reviews',
    situation: 'Three ordinary reviews spread over a day.',
    days: {
      tue: [
        '09:30-10:15 Code review (3) [theirs]',
        '13:00-13:45 Copy review (3) [mine]',
        '16:00-16:30 Backlog review (4) [theirs]',
      ],
    },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-catch-ups',
    situation: 'Two catch-ups with time between them.',
    days: {
      thu: ['11:00-11:30 Catch-up with Nina (2) [mine]', '15:00-15:30 Catch-up with Sol (2) [theirs]'],
    },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-hobby-nights',
    situation: 'Ordinary days and four evenings of a hobby.',
    days: {
      mon: ['10:00-11:00 Project meeting (4) [theirs]', '20:00-21:30 Ceramics'],
      tue: ['20:00-21:30 Ceramics'],
      wed: ['14:00-15:00 Client call (3) [mine]', '20:00-21:30 Ceramics'],
      thu: ['20:00-21:30 Ceramics'],
    },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-dentist-and-pitch',
    situation: 'A pitch in the morning and the dentist in the afternoon.',
    days: { fri: ['10:00-11:00 Pitch to the jury (5) [mine]', '16:00-17:00 Dentist'] },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-long-lunch-between',
    situation: 'Two meetings, a long lunch, two more, with room around each.',
    days: {
      wed: [
        '09:00-10:00 Planning circle (4) [theirs]',
        '11:00-11:45 Vendor check (3) [mine]',
        '12:00-14:00 Lunch with the team (6)',
        '15:00-16:00 Data session (4) [theirs]',
      ],
    },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-sunday-family',
    situation: 'Almoço de família no domingo e um jogo no sábado.',
    days: {
      mon: ['14:00-15:00 Reunião de pauta (5) [theirs]'],
      sat: ['16:00-19:00 Jogo do Theo'],
      sun: ['12:00-16:00 Almoço em família'],
    },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-design-sprint',
    situation: 'A two-hour design sprint session next to a short meeting.',
    days: { mon: ['10:00-12:00 Design sprint (6) [mine]', '12:00-12:30 Sprint wrap-up (6) [mine]'] },
    expected: { speak: false },
  },
  {
    id: 'e-quiet-steady-day',
    situation: 'Four hours of mixed work with half-hour pauses.',
    days: {
      thu: [
        '09:00-10:00 Write the outline [mine]',
        '10:45-11:45 Tutor meeting (3) [theirs]',
        '13:30-14:30 Read the feedback [mine]',
        '15:30-16:30 Office hours (3) [mine]',
      ],
    },
    expected: { speak: false },
  },
]
