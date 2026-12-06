/**
 * Labelled event titles used to measure the classifier.
 *
 * IMPORTANT: this corpus is hand-written, not taken from real calendars. It
 * is biased towards titles its author could think of, so the scores it gives
 * are an optimistic floor for regression checks, not an estimate of accuracy
 * on real users. See eval/README.md for how to add anonymised real titles.
 *
 * Row: [title, attendee count, 'HH:MM-HH:MM', expected class].
 * The expected class is the one a person would pick for the event.
 */

import type { EventClass } from '../types'

export type CorpusRow = readonly [title: string, attendees: number, time: string, expected: EventClass]

export const CORPUS: readonly CorpusRow[] = [
  // ── high-stakes ──────────────────────────────────────────────────────────
  ['Investor update', 3, '10:00-11:00', 'high-stakes'],
  ['Series A pitch', 4, '14:00-15:30', 'high-stakes'],
  ['Board meeting', 8, '09:00-11:00', 'high-stakes'],
  ['Client presentation', 5, '15:00-16:00', 'high-stakes'],
  ['Contract signing', 3, '11:00-12:00', 'high-stakes'],
  ['Due diligence call', 6, '13:00-14:30', 'high-stakes'],
  ['Entrevista com candidato', 2, '10:00-11:00', 'high-stakes'],
  ['Apresentação para o cliente', 6, '14:00-15:00', 'high-stakes'],
  ['Reunião com investidores', 5, '16:00-17:00', 'high-stakes'],
  ['Lançamento do produto', 12, '10:00-11:30', 'high-stakes'],
  ['Revisão de orçamento', 4, '09:30-11:00', 'high-stakes'],
  ['Assinatura do contrato', 3, '15:00-16:00', 'high-stakes'],
  ['Presentación a inversores', 5, '11:00-12:00', 'high-stakes'],
  ['Entretien candidat développeur', 2, '14:00-15:00', 'high-stakes'],
  ['Präsentation beim Kunden', 4, '10:00-11:00', 'high-stakes'],
  ['Colloquio con il candidato', 2, '15:00-16:00', 'high-stakes'],
  ['Annual performance review', 2, '10:00-11:00', 'high-stakes'],
  ['Legal compliance sign-off', 3, '13:00-14:00', 'high-stakes'],
  ['CEO offsite prep', 3, '09:00-10:30', 'high-stakes'],
  ['Product launch go/no-go', 9, '11:00-12:00', 'high-stakes'],

  // ── deep-work ────────────────────────────────────────────────────────────
  ['Deep work', 0, '09:00-11:30', 'deep-work'],
  ['Focus block', 0, '08:30-10:30', 'deep-work'],
  ['Bloco de foco', 0, '09:00-11:00', 'deep-work'],
  ['Writing: Q3 strategy doc', 0, '09:00-11:00', 'deep-work'],
  ['Coding — payments refactor', 0, '10:00-12:00', 'deep-work'],
  ['Trabalho profundo', 0, '08:00-10:00', 'deep-work'],
  ['No meetings', 0, '13:00-17:00', 'deep-work'],
  ['Research: pricing models', 0, '09:30-11:30', 'deep-work'],
  ['Estudo de arquitetura', 0, '14:00-16:00', 'deep-work'],
  ['Rascunho da proposta', 0, '10:00-12:00', 'deep-work'],
  ['Designing the onboarding flow', 0, '09:00-11:00', 'deep-work'],
  ['Protected time', 0, '08:00-10:00', 'deep-work'],
  ['Sprint de desenvolvimento', 0, '09:00-12:00', 'deep-work'],
  ['Concentración: informe anual', 0, '09:00-11:00', 'deep-work'],
  ['Travail de fond', 0, '09:00-11:00', 'deep-work'],

  // ── collaborative ────────────────────────────────────────────────────────
  ['Weekly sync', 6, '10:00-10:30', 'collaborative'],
  ['Team standup', 7, '09:30-09:45', 'collaborative'],
  ['1:1 with Maria', 1, '11:00-11:30', 'collaborative'],
  ['Sprint retrospective', 8, '16:00-17:00', 'collaborative'],
  ['Planning workshop', 6, '10:00-12:00', 'collaborative'],
  ['Kickoff — Project Atlas', 9, '14:00-15:00', 'collaborative'],
  ['Brainstorm: campaign ideas', 5, '15:00-16:00', 'collaborative'],
  ['Reunião de alinhamento', 5, '10:00-10:45', 'collaborative'],
  ['Retrospectiva da sprint', 7, '15:00-16:00', 'collaborative'],
  ['Planejamento trimestral', 10, '09:00-12:00', 'collaborative'],
  ['Reunión de equipo', 6, '11:00-11:45', 'collaborative'],
  ['Réunion hebdomadaire', 5, '10:00-10:45', 'collaborative'],
  ['Teambesprechung', 6, '09:00-09:45', 'collaborative'],
  ['Riunione di allineamento', 5, '11:00-11:45', 'collaborative'],
  ['Design critique', 4, '14:00-15:00', 'collaborative'],
  ['Product sync', 5, '13:00-13:45', 'collaborative'],
  ['Daily', 6, '09:15-09:30', 'collaborative'],
  ['Sync com o time de dados', 4, '16:00-16:30', 'collaborative'],

  // ── administrative ───────────────────────────────────────────────────────
  ['Admin tasks', 0, '16:00-16:30', 'administrative'],
  ['Email triage', 0, '08:30-09:00', 'administrative'],
  ['Expense report', 0, '17:00-17:30', 'administrative'],
  ['Inbox zero', 0, '17:00-17:30', 'administrative'],
  ['Pagar notas fiscais', 0, '15:00-15:30', 'administrative'],
  ['Atualizar relatório semanal', 0, '16:30-17:00', 'administrative'],
  ['Invoices', 0, '16:00-16:30', 'administrative'],
  ['Burocracia', 0, '14:00-14:30', 'administrative'],
  ['Paperwork', 0, '15:00-15:30', 'administrative'],
  ['Revisar despesas', 0, '17:00-17:30', 'administrative'],

  // ── social ───────────────────────────────────────────────────────────────
  ['Team lunch', 8, '12:00-13:30', 'social'],
  ['Happy hour', 10, '18:00-20:00', 'social'],
  ['Almoço com a equipe', 6, '12:00-13:30', 'social'],
  ['Jantar de confraternização', 12, '19:30-22:00', 'social'],
  ['Coffee with Ana', 1, '15:00-15:30', 'social'],
  ['Birthday drinks', 6, '19:00-21:00', 'social'],
  ['Aniversário do João', 8, '20:00-23:00', 'social'],
  ['Networking dinner', 6, '19:00-21:30', 'social'],
  ['Café com o Pedro', 1, '16:00-16:30', 'social'],
  ['Brunch', 3, '11:00-13:00', 'social'],
  ['Comida de empresa', 20, '14:00-16:00', 'social'],
  ['Déjeuner d\'équipe', 7, '12:30-14:00', 'social'],
  ['Mittagessen mit dem Team', 6, '12:00-13:00', 'social'],

  // ── personal ─────────────────────────────────────────────────────────────
  ['Gym', 0, '07:00-08:00', 'personal'],
  ['Academia', 0, '06:30-07:30', 'personal'],
  ['Dentist appointment', 0, '09:00-10:00', 'personal'],
  ['Consulta médica', 0, '08:30-09:30', 'personal'],
  ['Yoga', 0, '18:30-19:30', 'personal'],
  ['Terapia', 0, '17:00-18:00', 'personal'],
  ['Therapy', 0, '12:00-13:00', 'personal'],
  ['Corrida', 0, '06:00-07:00', 'personal'],
  ['Pilates', 0, '18:00-19:00', 'personal'],
  ['Family dinner', 0, '19:00-21:00', 'personal'],
  ['Aula de natação do Leo', 0, '17:00-18:00', 'personal'],
  ['Exame de sangue', 0, '07:30-08:00', 'personal'],
  ['Crossfit', 0, '06:00-07:00', 'personal'],
  ['Cabelo', 0, '10:00-11:00', 'personal'],
  ['Pick up kids', 0, '16:00-16:30', 'personal'],

  // ── travel ───────────────────────────────────────────────────────────────
  ['Flight to NYC', 0, '07:00-15:00', 'travel'],
  ['Voo GRU → CGH', 0, '09:00-10:00', 'travel'],
  ['Airport transfer', 0, '05:00-06:00', 'travel'],
  ['Hotel check-in', 0, '15:00-15:30', 'travel'],
  ['Embarque', 0, '06:30-07:00', 'travel'],
  ['Viagem para São Paulo', 0, '08:00-12:00', 'travel'],
  ['Train to Boston', 0, '08:00-12:00', 'travel'],
  ['Trem para o Rio', 0, '07:00-11:00', 'travel'],
  ['Taxi to airport', 0, '04:30-05:15', 'travel'],
  ['Arrival at hotel', 0, '19:00-19:30', 'travel'],

  // ── recovery ─────────────────────────────────────────────────────────────
  ['Break', 0, '15:00-15:30', 'recovery'],
  ['Descanso', 0, '14:00-14:30', 'recovery'],
  ['Pausa', 0, '15:30-16:00', 'recovery'],
  ['Recharge', 0, '16:00-16:30', 'recovery'],
  ['Folga', 0, '09:00-17:00', 'recovery'],
  ['Breathing room', 0, '12:00-12:30', 'recovery'],
  ['Decompression time', 0, '17:30-18:00', 'recovery'],
  ['Recovery', 0, '13:00-13:30', 'recovery'],

  // ── hard negatives: wording that tempts a keyword into the wrong class ──
  ['Democracy and technology reading group', 8, '17:00-18:00', 'collaborative'],
  ['Runbook walkthrough', 4, '11:00-11:45', 'collaborative'],
  ['Breaking changes sync', 5, '10:00-10:30', 'collaborative'],
  ['Book club: The Overstory', 7, '19:00-20:30', 'social'],
  ['Block party planning', 6, '16:00-17:00', 'collaborative'],
  ['Restful Friday workshop', 5, '14:00-15:30', 'collaborative'],
  ['Personal finance workshop', 12, '17:00-18:00', 'collaborative'],
  ['Interview the interviewers (calibration)', 4, '15:00-16:00', 'collaborative'],
  ['Legal team lunch', 8, '12:00-13:00', 'social'],
  ['Flight safety training', 20, '10:00-12:00', 'collaborative'],
  ['Walk the dog', 0, '07:00-07:30', 'personal'],
]
