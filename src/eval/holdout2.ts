/**
 * Hold-out batch 2: titles written after batch 1 was burned (the first
 * structural-guess change was motivated by it) and BEFORE the vocabulary work
 * that this batch measures. Same rules as holdout.ts: never tune keywords
 * against these rows; write a batch 3 instead.
 *
 * Row: [title, attendee count, 'HH:MM-HH:MM', expected class].
 */

import type { CorpusRow } from './corpus'

export const HOLDOUT2: readonly CorpusRow[] = [
  // ── high-stakes ──────────────────────────────────────────────────────────
  ['Earnings call prep with CFO', 4, '09:00-10:00', 'high-stakes'],
  ['Keynote at the summit', 300, '11:00-12:00', 'high-stakes'],
  ['Acquisition term sheet review', 5, '15:00-16:30', 'high-stakes'],
  ['Regulator hearing', 7, '10:00-12:00', 'high-stakes'],
  ['Promotion committee', 6, '14:00-15:30', 'high-stakes'],
  ['Negotiation with the union', 8, '09:00-12:00', 'high-stakes'],
  ['Defesa de tese', 5, '14:00-17:00', 'high-stakes'],
  ['Reunião de diretoria', 9, '10:00-12:00', 'high-stakes'],
  ['Proposta comercial para a Petrobras', 6, '16:00-17:00', 'high-stakes'],
  ['Presentación de resultados al comité', 8, '11:00-12:00', 'high-stakes'],
  ['Négociation du contrat cadre', 5, '14:00-16:00', 'high-stakes'],
  ['Jahresgespräch mit der Chefin', 2, '10:00-11:00', 'high-stakes'],

  // ── deep-work ────────────────────────────────────────────────────────────
  ['Model training run analysis', 0, '09:00-11:30', 'deep-work'],
  ['Draft the whitepaper', 0, '10:00-13:00', 'deep-work'],
  ['Refactor the billing service', 0, '13:00-16:00', 'deep-work'],
  ['Literature review', 0, '09:00-12:00', 'deep-work'],
  ['Solve the scheduling bug', 0, '14:00-17:00', 'deep-work'],
  ['Estudar para a prova de certificação', 0, '19:00-21:00', 'deep-work'],
  ['Revisão do artigo científico', 0, '09:00-11:00', 'deep-work'],
  ['Análisis de datos de ventas', 0, '10:00-12:30', 'deep-work'],
  ['Rédaction du rapport annuel', 0, '09:00-12:00', 'deep-work'],
  ['Schreibzeit: Dissertation', 0, '08:30-11:30', 'deep-work'],

  // ── collaborative ────────────────────────────────────────────────────────
  ['Backlog grooming', 7, '11:00-12:00', 'collaborative'],
  ['Cross-team dependency review', 9, '15:00-16:00', 'collaborative'],
  ['Mob programming session', 5, '14:00-16:00', 'collaborative'],
  ['Hackathon kickoff', 30, '10:00-11:00', 'collaborative'],
  ['Q&A with the founders', 50, '16:00-17:00', 'collaborative'],
  ['Standup do time de produto', 8, '09:15-09:30', 'collaborative'],
  ['Reunião de planejamento da sprint', 9, '10:00-11:30', 'collaborative'],
  ['Revisão de código em dupla', 2, '15:00-16:00', 'collaborative'],
  ['Taller de ideación', 8, '10:00-12:00', 'collaborative'],
  ["Point d'équipe du lundi", 6, '09:30-10:00', 'collaborative'],
  ['Abstimmung mit dem Vertrieb', 4, '13:00-14:00', 'collaborative'],

  // ── administrative ───────────────────────────────────────────────────────
  ['Submit travel receipts', 0, '16:00-16:30', 'administrative'],
  ['Update CRM records', 0, '15:00-16:00', 'administrative'],
  ['Book flights for the offsite', 0, '10:00-10:30', 'administrative'],
  ['Approve purchase orders', 0, '09:00-09:30', 'administrative'],
  ['Review payroll', 0, '14:00-15:00', 'administrative'],
  ['Fechar o caixa do mês', 0, '16:00-17:00', 'administrative'],
  ['Marcar consultas e reuniões da semana', 0, '08:00-08:30', 'administrative'],
  ['Declaración de impuestos', 0, '10:00-11:00', 'administrative'],
  ['Classer les factures', 0, '16:00-16:45', 'administrative'],
  ['Spesenabrechnung', 0, '16:30-17:00', 'administrative'],

  // ── social ───────────────────────────────────────────────────────────────
  ['Baby shower for Dana', 18, '15:00-17:00', 'social'],
  ['Housewarming party', 25, '19:00-23:00', 'social'],
  ['Wine tasting with the team', 12, '18:00-20:00', 'social'],
  ['Bowling night', 14, '19:00-21:30', 'social'],
  ['Welcome lunch for the interns', 20, '12:00-13:30', 'social'],
  ['Festa de fim de ano', 60, '19:00-23:59', 'social'],
  ['Pizza com o pessoal do time', 9, '19:30-21:30', 'social'],
  ['Cena de despedida', 11, '20:30-23:00', 'social'],
  ['Apéro de la team', 10, '18:00-19:30', 'social'],
  ['Grillabend im Büro', 22, '17:00-21:00', 'social'],

  // ── personal ─────────────────────────────────────────────────────────────
  ['Soccer practice', 0, '17:30-19:00', 'personal'],
  ['Oil change', 0, '08:00-09:00', 'personal'],
  ['Eye exam', 0, '10:00-11:00', 'personal'],
  ['Vet appointment', 0, '16:00-16:45', 'personal'],
  ['Passport renewal', 0, '09:00-10:00', 'personal'],
  ['Aula de inglês', 0, '19:00-20:00', 'personal'],
  ['Fisioterapia', 0, '08:00-09:00', 'personal'],
  ['Reunião da escola do Pedro', 0, '18:00-19:00', 'personal'],
  ['Clase de guitarra', 0, '18:00-19:00', 'personal'],
  ['Médecin généraliste', 0, '09:30-10:15', 'personal'],
  ['Friseur', 0, '14:00-15:00', 'personal'],

  // ── travel ───────────────────────────────────────────────────────────────
  ['Boarding, gate B12', 0, '14:30-15:00', 'travel'],
  ['Rental car pickup', 0, '16:00-16:30', 'travel'],
  ['Ferry to the island', 0, '09:00-11:00', 'travel'],
  ['Connecting flight to Chicago', 0, '12:00-14:00', 'travel'],
  ['Ônibus para Campinas', 0, '07:00-09:00', 'travel'],
  ['Deslocamento até o cliente', 0, '08:00-09:00', 'travel'],
  ['Check-in do hotel em Lisboa', 0, '15:00-15:30', 'travel'],
  ['Vuelo a Madrid', 0, '07:00-09:30', 'travel'],
  ['Train pour Marseille', 0, '08:00-11:30', 'travel'],
  ['Flughafentransfer', 0, '05:30-06:30', 'travel'],

  // ── recovery ─────────────────────────────────────────────────────────────
  ['Quiet time', 0, '14:00-14:30', 'recovery'],
  ['Stretch break', 0, '11:00-11:15', 'recovery'],
  ['Power nap', 0, '13:30-13:50', 'recovery'],
  ['Time to breathe', 0, '16:00-16:30', 'recovery'],
  ['Intervalo para respirar', 0, '15:00-15:20', 'recovery'],
  ['Hora do almoço (livre)', 0, '12:00-13:00', 'recovery'],
  ['Siesta', 0, '14:00-14:30', 'recovery'],
  ['Pause café', 0, '10:30-10:45', 'recovery'],
  ['Erholungspause', 0, '15:00-15:30', 'recovery'],
]
