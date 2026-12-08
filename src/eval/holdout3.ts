/**
 * Hold-out batch 3: written after the vocabulary pass, aiming at titles that
 * pass did not target. Batches 1 and 2 are burned: batch 1 motivated the
 * structural-guess change and batch 2's titles were in view while the
 * vocabulary was written, so their scores are inflated. Treat this batch's
 * first-run score as the honest one, and write batch 4 before the next
 * vocabulary change.
 *
 * Row: [title, attendee count, 'HH:MM-HH:MM', expected class].
 */

import type { CorpusRow } from './corpus'

export const HOLDOUT3: readonly CorpusRow[] = [
  // ── high-stakes ──────────────────────────────────────────────────────────
  ['Series B term discussion with lead', 4, '11:00-12:00', 'high-stakes'],
  ['Customer escalation: Globex', 6, '15:00-16:00', 'high-stakes'],
  ['Exec review of FY27 plan', 9, '10:00-12:00', 'high-stakes'],
  ['Offer call with candidate', 2, '17:00-17:30', 'high-stakes'],
  ['Press briefing', 10, '09:00-10:00', 'high-stakes'],
  ['Security incident war room', 12, '03:00-05:00', 'high-stakes'],
  ['Reunião de fechamento do contrato com a Vale', 5, '14:00-15:30', 'high-stakes'],
  ['Apresentação para a diretoria executiva', 11, '09:00-10:30', 'high-stakes'],
  ['Revisión anual de desempeño', 2, '16:00-17:00', 'high-stakes'],
  ["Séance du conseil d'administration", 8, '14:00-17:00', 'high-stakes'],

  // ── deep-work ────────────────────────────────────────────────────────────
  ['Write chapter 4', 0, '08:00-11:00', 'deep-work'],
  ['Architecture sketch for the new pipeline', 0, '09:30-12:00', 'deep-work'],
  ['Learn Rust: ownership chapter', 0, '20:00-22:00', 'deep-work'],
  ['Investigate memory leak', 0, '14:00-17:00', 'deep-work'],
  ['Escrever o capítulo de metodologia', 0, '08:30-11:30', 'deep-work'],
  ['Montar o modelo financeiro', 0, '13:30-16:30', 'deep-work'],
  ['Leitura técnica: sistemas distribuídos', 0, '10:00-12:00', 'deep-work'],
  ['Diseñar la arquitectura del módulo', 0, '09:00-12:00', 'deep-work'],
  ['Préparer le dossier de recherche', 0, '09:00-12:00', 'deep-work'],

  // ── collaborative ────────────────────────────────────────────────────────
  ['Roadmap review', 8, '14:00-15:00', 'collaborative'],
  ['Launch readiness check-in', 9, '16:00-16:45', 'collaborative'],
  ['API design jam', 5, '11:00-12:30', 'collaborative'],
  ['Cross-functional huddle', 7, '09:00-09:30', 'collaborative'],
  ['Mentoring session with Tomás', 1, '15:00-15:45', 'collaborative'],
  ['Conversa de alinhamento com o produto', 4, '14:00-14:45', 'collaborative'],
  ['Revisão semanal de métricas', 6, '10:00-11:00', 'collaborative'],
  ['Sesión de trabajo con diseño', 4, '15:00-16:30', 'collaborative'],
  ['Réunion de coordination technique', 7, '10:00-11:00', 'collaborative'],

  // ── administrative ───────────────────────────────────────────────────────
  ['Update my resume on the portal', 0, '17:00-17:30', 'administrative'],
  ['Sort out vacation requests', 0, '09:00-09:30', 'administrative'],
  ['File quarterly VAT', 0, '14:00-15:00', 'administrative'],
  ['Cancel unused subscriptions', 0, '16:00-16:30', 'administrative'],
  ['Responder pendências do financeiro', 0, '08:30-09:30', 'administrative'],
  ['Pagar boletos', 0, '10:00-10:30', 'administrative'],
  ['Conferir extratos bancários', 0, '15:30-16:00', 'administrative'],
  ['Organizar la agenda del trimestre', 0, '08:00-08:45', 'administrative'],

  // ── social ───────────────────────────────────────────────────────────────
  ['Post-launch celebration', 22, '17:00-19:00', 'social'],
  ['Trivia night with the department', 16, '19:00-21:00', 'social'],
  ['Walk and talk with Sam', 1, '13:00-13:45', 'social'],
  ['Sunday potluck', 12, '13:00-17:00', 'social'],
  ['Happy hour no bar do Zé', 12, '18:30-21:00', 'social'],
  ['Comemoração dos 5 anos da empresa', 80, '16:00-19:00', 'social'],
  ['Cumpleaños de Lucía', 14, '20:00-23:00', 'social'],
  ['Soirée jeux de société', 8, '20:00-23:00', 'social'],

  // ── personal ─────────────────────────────────────────────────────────────
  ['Dentist cleaning', 0, '08:00-09:00', 'personal'],
  ["Kid's recital", 0, '18:00-19:30', 'personal'],
  ['Pick up dry cleaning', 0, '17:30-18:00', 'personal'],
  ["Mom's birthday call", 0, '19:00-19:30', 'personal'],
  ['Exame de vista', 0, '09:00-10:00', 'personal'],
  ['Aula de violão do Gabriel', 0, '16:00-17:00', 'personal'],
  ['Corte de cabelo', 0, '12:00-13:00', 'personal'],
  ['Clase de yoga', 0, '07:00-08:00', 'personal'],
  ['Séance de kiné', 0, '18:00-19:00', 'personal'],

  // ── travel ───────────────────────────────────────────────────────────────
  ['Flight to Denver', 0, '06:30-09:30', 'travel'],
  ['Train to Edinburgh', 0, '08:00-13:00', 'travel'],
  ['Airport pickup', 0, '15:00-16:00', 'travel'],
  ['Cab to the venue', 0, '08:00-08:30', 'travel'],
  ['Viagem a trabalho: Recife', 0, '05:00-08:00', 'travel'],
  ['Chegada em Salvador', 0, '14:00-14:30', 'travel'],
  ['Llegada al hotel', 0, '17:00-17:30', 'travel'],
  ['Taxi vers la gare', 0, '07:00-07:30', 'travel'],

  // ── recovery ─────────────────────────────────────────────────────────────
  ['Lunch (blocked)', 0, '12:00-13:00', 'recovery'],
  ['Wind down', 0, '17:30-18:00', 'recovery'],
  ['Short walk', 0, '15:00-15:20', 'recovery'],
  ['Descompressão', 0, '16:00-16:30', 'recovery'],
  ['Pausa para recarregar', 0, '15:00-15:30', 'recovery'],
  ['Temps calme', 0, '14:00-14:30', 'recovery'],
]
