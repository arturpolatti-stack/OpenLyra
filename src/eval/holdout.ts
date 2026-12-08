/**
 * Hold-out titles for the classifier, written AFTER the keyword lists were
 * fixed and without consulting them. Nothing here may be used to tune keywords
 * or thresholds: the score on this set is the honest one, and it only stays
 * honest while the rows stay untouched. Add new rows to a new batch, and
 * record the first-run score before fixing anything.
 *
 * Still hand-written by the maintainers, so it measures how well the lists
 * generalise to titles nobody tuned for, not accuracy on real calendars.
 *
 * Row: [title, attendee count, 'HH:MM-HH:MM', expected class], as in corpus.ts.
 */

import type { CorpusRow } from './corpus'

export const HOLDOUT: readonly CorpusRow[] = [
  // ── high-stakes ──────────────────────────────────────────────────────────
  ['Quarterly business review with Acme', 7, '14:00-15:30', 'high-stakes'],
  ['Pitch to Sequoia', 4, '10:00-11:00', 'high-stakes'],
  ['Fundraising call: lead investor', 3, '16:00-17:00', 'high-stakes'],
  ['Final round interview', 4, '11:00-12:30', 'high-stakes'],
  ['Demo day', 40, '13:00-17:00', 'high-stakes'],
  ['Audit kickoff with external auditors', 6, '09:00-10:00', 'high-stakes'],
  ['Negociação de contrato com fornecedor', 4, '15:00-16:30', 'high-stakes'],
  ['Reunião do conselho', 9, '09:00-12:00', 'high-stakes'],
  ['Apresentação de resultados ao board', 12, '10:00-11:30', 'high-stakes'],
  ['Comité de dirección', 8, '09:30-11:30', 'high-stakes'],
  ['Entrevista final de candidata a diretora', 3, '14:00-15:00', 'high-stakes'],
  ['Pitch aux investisseurs', 5, '10:00-11:00', 'high-stakes'],
  ['Vorstandssitzung', 7, '09:00-11:00', 'high-stakes'],
  ['Sign the lease', 3, '12:00-13:00', 'high-stakes'],
  ['Performance review: Joao', 2, '15:00-16:00', 'high-stakes'],
  ['Go-live approval', 10, '17:00-18:00', 'high-stakes'],

  // ── deep-work ────────────────────────────────────────────────────────────
  ['Heads down: migration script', 0, '09:00-12:00', 'deep-work'],
  ['Write RFC for caching layer', 0, '14:00-17:00', 'deep-work'],
  ['Thesis writing', 0, '08:00-11:00', 'deep-work'],
  ['Debug flaky payment tests', 0, '10:00-12:30', 'deep-work'],
  ['Escrever relatório de pesquisa', 0, '09:00-11:30', 'deep-work'],
  ['Tempo de concentração', 0, '14:00-16:00', 'deep-work'],
  ['Programar o módulo de pagamentos', 0, '09:30-12:00', 'deep-work'],
  ['Redacción del informe trimestral', 0, '10:00-13:00', 'deep-work'],
  ['Bloc de concentration', 0, '09:00-11:00', 'deep-work'],
  ['Konzentrationszeit', 0, '13:00-15:00', 'deep-work'],
  ['Prototype the new dashboard', 0, '13:00-16:00', 'deep-work'],
  ['Data analysis: churn cohorts', 1, '10:00-12:00', 'deep-work'],
  ['Review pull requests', 0, '15:00-16:30', 'deep-work'],
  ['Focus: grant proposal', 0, '09:00-12:00', 'deep-work'],

  // ── collaborative ────────────────────────────────────────────────────────
  ['Sprint planning', 8, '10:00-11:30', 'collaborative'],
  ['Design review: checkout', 5, '15:00-16:00', 'collaborative'],
  ['Pair programming with Lena', 1, '14:00-16:00', 'collaborative'],
  ['Workshop de roadmap', 9, '13:30-16:30', 'collaborative'],
  ['Alinhamento semanal do time', 6, '09:30-10:00', 'collaborative'],
  ['Reunión de seguimiento', 4, '11:00-11:45', 'collaborative'],
  ['Atelier de conception', 6, '14:00-16:00', 'collaborative'],
  ['Team sync: platform', 7, '11:00-11:30', 'collaborative'],
  ['Postmortem: Tuesday outage', 8, '16:00-17:00', 'collaborative'],
  ['Customer discovery debrief', 5, '12:00-12:45', 'collaborative'],
  ['Architecture discussion', 6, '10:00-11:00', 'collaborative'],
  ['Onboarding session for new hires', 10, '10:00-11:00', 'collaborative'],
  ['Office hours', 4, '16:00-17:00', 'collaborative'],
  ['Estimation session', 6, '14:00-15:00', 'collaborative'],

  // ── administrative ───────────────────────────────────────────────────────
  ['Timesheets', 0, '16:30-17:00', 'administrative'],
  ['Clear inbox', 0, '08:30-09:00', 'administrative'],
  ['Reconcile credit card statements', 0, '15:00-16:00', 'administrative'],
  ['Renew software licenses', 0, '11:00-11:30', 'administrative'],
  ['Organizar documentos fiscais', 0, '16:00-17:00', 'administrative'],
  ['Responder e-mails', 0, '08:00-08:45', 'administrative'],
  ['Preencher formulário de reembolso', 0, '17:00-17:30', 'administrative'],
  ['Gastos del mes', 0, '16:00-16:45', 'administrative'],
  ['Remplir la note de frais', 0, '17:00-17:30', 'administrative'],
  ['Steuerunterlagen sortieren', 0, '15:00-16:00', 'administrative'],
  ['Weekly planning (solo)', 0, '08:30-09:00', 'administrative'],

  // ── social ───────────────────────────────────────────────────────────────
  ['Farewell drinks for Marco', 14, '17:30-19:00', 'social'],
  ['Team offsite dinner', 12, '19:30-22:00', 'social'],
  ['Lunch with Priya', 1, '12:30-13:30', 'social'],
  ['Pizza Friday', 15, '12:00-13:00', 'social'],
  ['Churrasco da firma', 25, '12:00-16:00', 'social'],
  ['Cervejinha depois do trabalho', 8, '18:00-20:00', 'social'],
  ['Almoço de aniversário da Carol', 10, '12:30-14:00', 'social'],
  ['Afterwork con el equipo', 9, '18:30-20:30', 'social'],
  ['Pot de départ de Claire', 20, '17:00-18:30', 'social'],
  ['Weihnachtsfeier', 40, '18:00-23:00', 'social'],
  ['Coffee chat with a mentor', 1, '10:30-11:00', 'social'],
  ['Game night', 8, '20:00-23:00', 'social'],

  // ── personal ─────────────────────────────────────────────────────────────
  ['Parent-teacher conference', 0, '16:00-16:30', 'personal'],
  ['Physio', 0, '07:30-08:30', 'personal'],
  ['Piano lesson', 0, '17:00-18:00', 'personal'],
  ['Car service', 0, '08:00-09:00', 'personal'],
  ['Consulta com a dermatologista', 0, '14:00-15:00', 'personal'],
  ['Buscar as crianças na escola', 0, '16:45-17:15', 'personal'],
  ['Reunião de pais na escola', 0, '19:00-20:00', 'personal'],
  ['Natação', 0, '06:30-07:30', 'personal'],
  ['Cita con el médico', 0, '09:00-09:45', 'personal'],
  ['Rendez-vous chez le dentiste', 0, '11:30-12:15', 'personal'],
  ['Zahnarzttermin', 0, '15:30-16:30', 'personal'],
  ['Meditation', 0, '07:00-07:20', 'personal'],

  // ── travel ───────────────────────────────────────────────────────────────
  ['Flight LH 501 FRA-GRU', 0, '22:00-06:00', 'travel'],
  ['Drive to client site', 0, '07:00-09:00', 'travel'],
  ['Check-in at the hotel', 0, '15:00-15:30', 'travel'],
  ['Layover in Lisbon', 0, '11:00-14:00', 'travel'],
  ['Uber para o aeroporto', 0, '05:00-05:45', 'travel'],
  ['Voo para Brasília', 0, '13:00-15:00', 'travel'],
  ['Traslado al aeropuerto', 0, '06:00-07:00', 'travel'],
  ['Vol Paris-Lyon', 0, '08:00-09:10', 'travel'],
  ['Zugfahrt nach Berlin', 0, '09:00-13:00', 'travel'],
  ['Commute', 0, '08:00-08:45', 'travel'],

  // ── recovery ─────────────────────────────────────────────────────────────
  ['Lunch break', 0, '12:00-13:00', 'recovery'],
  ['Mental reset', 0, '15:00-15:20', 'recovery'],
  ['Walk outside', 0, '15:30-16:00', 'recovery'],
  ['Pausa para o café', 0, '15:30-15:50', 'recovery'],
  ['Hora de descanso', 0, '13:00-14:00', 'recovery'],
  ['Pausa para almorzar', 0, '13:00-14:00', 'recovery'],
  ['Pause déjeuner', 0, '12:30-13:30', 'recovery'],
  ['Mittagspause', 0, '12:00-13:00', 'recovery'],
  ['Nap', 0, '14:00-14:20', 'recovery'],
  ['Buffer', 0, '16:00-16:30', 'recovery'],
]
