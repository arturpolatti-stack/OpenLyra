/**
 * Hold-out batch 4. Written in one pass before any change to the classifier or
 * to the matcher, without running it and without reading the keyword lists
 * again, so its first-run score is the honest baseline for whatever comes next.
 * It stays honest only until its misses are read to decide a change: after
 * that it is a regression set, and batch 5 is needed.
 *
 * Titles are meant to look like real calendars: shorthand, names, brands,
 * typos, mixed languages. Labels are what a person would pick for the event.
 *
 * Row: [title, attendee count, 'HH:MM-HH:MM', expected class].
 */

import type { CorpusRow } from './corpus'

export const HOLDOUT4: readonly CorpusRow[] = [
  // ── high-stakes ──────────────────────────────────────────────────────────
  ['Final round: Priya (VP Eng)', 5, '14:00-15:30', 'high-stakes'],
  ['Q3 numbers to the board', 9, '10:00-11:00', 'high-stakes'],
  ['Term sheet walkthrough', 4, '16:00-17:00', 'high-stakes'],
  ['Pitch to Sequoia', 6, '11:00-12:00', 'high-stakes'],
  ['Demo day', 40, '13:00-16:00', 'high-stakes'],
  ['Audit kickoff with Deloitte', 8, '09:00-10:30', 'high-stakes'],
  ['Negociação final com fornecedor', 4, '15:00-16:30', 'high-stakes'],
  ['Defesa da tese', 6, '09:00-11:00', 'high-stakes'],
  ['Reunión con el comité de dirección', 7, '12:00-13:30', 'high-stakes'],
  ['Présentation des résultats annuels', 15, '10:00-11:30', 'high-stakes'],
  ['Gehaltsverhandlung', 2, '11:00-12:00', 'high-stakes'],
  ['Regulator hearing prep', 5, '08:00-09:30', 'high-stakes'],

  // ── deep-work ────────────────────────────────────────────────────────────
  ['Refactor billing module', 0, '09:00-12:00', 'deep-work'],
  ['Draft the grant proposal', 0, '10:00-13:00', 'deep-work'],
  ['Thesis writing', 0, '08:00-11:00', 'deep-work'],
  ['Model the pricing scenarios', 0, '14:00-17:00', 'deep-work'],
  ['Heads down: perf work', 0, '13:00-16:00', 'deep-work'],
  ['Estudar para a prova da OAB', 0, '19:00-22:00', 'deep-work'],
  ['Programar a integração com o Stripe', 0, '09:00-12:30', 'deep-work'],
  ['Redactar el informe trimestral', 0, '09:30-12:00', 'deep-work'],
  ['Analyse des données de churn', 0, '14:00-17:00', 'deep-work'],
  ['Bug bash prep: triage backlog', 0, '10:00-12:00', 'deep-work'],

  // ── collaborative ────────────────────────────────────────────────────────
  ['1:1 w/ Dana', 1, '11:00-11:30', 'collaborative'],
  ['Eng sync', 7, '10:00-10:30', 'collaborative'],
  ['Sprint planning', 8, '14:00-15:30', 'collaborative'],
  ['Retro', 8, '16:00-17:00', 'collaborative'],
  ['Design crit', 6, '15:00-16:00', 'collaborative'],
  ['Pairing on the auth bug', 1, '10:00-12:00', 'collaborative'],
  ['Alinhamento semanal do time', 9, '09:00-09:45', 'collaborative'],
  ['Brainstorm de campanha', 5, '14:00-15:30', 'collaborative'],
  ['Weekly con ventas', 6, '11:00-11:45', 'collaborative'],
  ['Point hebdo équipe produit', 8, '09:30-10:15', 'collaborative'],
  ['Standup', 9, '09:15-09:30', 'collaborative'],
  ['Workshop de OKRs', 12, '13:00-16:00', 'collaborative'],

  // ── administrative ───────────────────────────────────────────────────────
  ['Expense report', 0, '16:30-17:00', 'administrative'],
  ['Inbox zero', 0, '08:30-09:00', 'administrative'],
  ['Renew passport paperwork', 0, '12:30-13:00', 'administrative'],
  ['Timesheets', 0, '17:00-17:20', 'administrative'],
  ['Book flights for offsite', 0, '10:00-10:30', 'administrative'],
  ['Reply to recruiters', 0, '09:00-09:30', 'administrative'],
  ['Declaração do imposto de renda', 0, '20:00-21:00', 'administrative'],
  ['Emitir nota fiscal', 0, '11:00-11:15', 'administrative'],
  ['Pagar el alquiler', 0, '09:00-09:10', 'administrative'],
  ['Remplir la note de frais', 0, '17:00-17:30', 'administrative'],
  ['Update CRM', 0, '15:00-15:30', 'administrative'],

  // ── social ───────────────────────────────────────────────────────────────
  ['Drinks with the team', 10, '18:00-20:00', 'social'],
  ['Ana + Rui: dinner', 3, '20:00-22:00', 'social'],
  ['Game night', 6, '20:00-23:00', 'social'],
  ['Farewell lunch for Marcus', 14, '12:30-14:00', 'social'],
  ['Brunch com as meninas', 5, '11:00-13:00', 'social'],
  ['Churrasco na casa do João', 15, '13:00-18:00', 'social'],
  ['Cena de despedida', 9, '21:00-23:30', 'social'],
  ['Apéro chez Camille', 7, '19:00-21:30', 'social'],
  ['Wedding: Sofia & Ben', 120, '16:00-23:00', 'social'],
  ['Pub quiz', 8, '19:30-21:30', 'social'],

  // ── personal ─────────────────────────────────────────────────────────────
  ['Therapy', 0, '17:00-17:50', 'personal'],
  ['Dr appt', 0, '08:30-09:30', 'personal'],
  ['Parent-teacher conference', 0, '16:00-16:30', 'personal'],
  ['Vet: Biscuit shots', 0, '12:00-12:45', 'personal'],
  ['Haircut', 0, '18:00-18:45', 'personal'],
  ['Pediatra da Helena', 0, '15:00-16:00', 'personal'],
  ['Academia', 0, '06:30-07:30', 'personal'],
  ['Reunião de pais na escola', 0, '19:00-20:00', 'personal'],
  ['Cita con el dentista', 0, '10:00-11:00', 'personal'],
  ['Cours de piano', 0, '17:00-18:00', 'personal'],
  ['Gym', 0, '07:00-08:00', 'personal'],

  // ── travel ───────────────────────────────────────────────────────────────
  ['Uber to airport', 0, '04:30-05:15', 'travel'],
  ['LHR → JFK', 0, '10:00-13:00', 'travel'],
  ['Drive to Lisbon', 0, '08:00-11:30', 'travel'],
  ['Hotel check-in', 0, '15:00-15:30', 'travel'],
  ['Ônibus para Campinas', 0, '07:00-09:00', 'travel'],
  ['Voo para Brasília', 0, '06:00-08:00', 'travel'],
  ['Traslado al aeropuerto', 0, '05:00-06:00', 'travel'],
  ['TGV Paris-Lyon', 0, '09:12-11:12', 'travel'],
  ['Commute', 0, '08:00-08:45', 'travel'],

  // ── recovery ─────────────────────────────────────────────────────────────
  ['Lunch', 0, '12:30-13:15', 'recovery'],
  ['Nap', 0, '14:00-14:30', 'recovery'],
  ['Meditation', 0, '07:30-07:50', 'recovery'],
  ['Break', 0, '15:30-15:45', 'recovery'],
  ['Walk outside', 0, '13:00-13:30', 'recovery'],
  ['Almoço', 0, '12:00-13:00', 'recovery'],
  ['Sesta', 0, '14:00-14:30', 'recovery'],
  ['Pause déjeuner', 0, '12:30-13:30', 'recovery'],
  ['Offline hour', 0, '16:00-17:00', 'recovery'],
]
