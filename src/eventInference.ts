/**
 * LYRA — Event Nature Inference Layer
 * Sits between raw calendar data and the structural rules engine.
 * Classifies what each event actually IS, not just when it is.
 *
 * Does not modify the rules engine. Enriches event data before it enters.
 */

import type { CalendarEvent } from './rulesEngine'

// ─── Types ────────────────────────────────────────────────────────────────────

export type EventClass =
  | 'deep-work'
  | 'collaborative'
  | 'high-stakes'
  | 'administrative'
  | 'social'
  | 'personal'
  | 'travel'
  | 'recovery'

export type InferenceConfidence = 'high' | 'medium' | 'low'

export interface EventNature {
  class: EventClass
  confidence: InferenceConfidence
  signals: string[]
  assumption: boolean   // true when confidence === 'medium' → surface to user
}

export interface EventSuggestion {
  type: 'buffer' | 'title' | 'description' | 'duration'
  message: string
  action?: { type: string; minutes?: number }
}

export interface InvitePrompt {
  prompt: string
  eventId: string
}

export const EVENT_CLASS_LABELS: Record<EventClass, string> = {
  'high-stakes':    'High-stakes',
  'deep-work':      'Deep work',
  'collaborative':  'Collaborative',
  'administrative': 'Administrative',
  'social':         'Social',
  'personal':       'Personal',
  'travel':         'Travel',
  'recovery':       'Recovery',
}

// ─── Signal keyword banks ─────────────────────────────────────────────────────

const KW: Record<EventClass, string[]> = {
  'high-stakes': [
    'investor', 'investidor', 'pitch', 'board', 'fundraise', 'fundraising',
    'due diligence', 'signing', 'assinatura', 'contrato', 'contract',
    'launch', 'lançamento', 'demo day', 'performance review', 'avaliação',
    'approval', 'aprovação', 'legal', 'compliance', 'ceo', 'cto', 'coo', 'cfo',
    'presentation', 'apresentação', 'apresentacao', 'entrevista', 'interview',
    'client presentation', 'client pitch', 'reunião com cliente',
    'annual review', 'revisão anual', 'budget', 'orçamento',
  ],
  'deep-work': [
    'foco', 'focus', 'deep work', 'deep-work', 'concentra', 'trabalho profundo',
    'bloco de foco', 'focus block', 'protected time', 'no meetings',
    'sem reuniões', 'coding', 'writing', 'research', 'building', 'designing',
    'desenvolvimento', 'development', 'draft', 'rascunho', 'criação', 'create',
    'sprint', 'solo work', 'trabalho solo', 'study', 'estudo',
  ],
  'collaborative': [
    'reunião', 'reuniao', 'meeting', 'sync', 'sincronia', 'standup', 'stand-up',
    '1:1', '1on1', 'one-on-one', 'retro', 'retrospective', 'retrospectiva',
    'planning', 'planejamento', 'kickoff', 'kick-off', 'call', 'workshop',
    'brainstorm', 'weekly', 'daily', 'monthly', 'team meeting', 'all hands',
    'town hall', 'quarterly', 'trimestral', 'alignment', 'alinhamento',
  ],
  'administrative': [
    'admin', 'e-mail', 'email', 'inbox', 'invoice', 'nota fiscal',
    'expense', 'despesa', 'tarefas', 'tasks', 'to-do', 'todo',
    'atualizar', 'update status', 'relatório', 'relatorio', 'report',
    'paperwork', 'burocracia', 'filing', 'archiving',
  ],
  'social': [
    'jantar', 'dinner', 'almoço', 'almoco', 'lunch', 'brunch', 'lanche',
    'happy hour', 'drinks', 'café', 'coffee', 'catch up', 'catch-up',
    'networking', 'celebração', 'celebration', 'aniversário', 'birthday',
    'confraternização', 'team lunch', 'team dinner',
  ],
  'personal': [
    'academia', 'gym', 'crossfit', 'pilates', 'yoga', 'corrida', 'run',
    'treino', 'workout', 'spinning', 'natação', 'swim', 'musculação',
    'médico', 'medico', 'doctor', 'dentist', 'dentista',
    'therapy', 'terapeuta', 'psicólogo', 'psicologa', 'consulta', 'exame',
    'pessoal', 'personal', 'família', 'familia', 'family',
  ],
  'travel': [
    'gru', 'cgh', 'sdu', 'gig', 'aeroporto', 'airport', 'flight', 'voo',
    'embarque', 'boarding', 'check-in', 'hotel', 'transfer', 'shuttle',
    'uber para', 'taxi', 'viagem', 'trip', 'partida', 'chegada', 'arrival',
    'departure', 'onibus', 'ônibus', 'trem',
  ],
  'recovery': [
    'rest', 'recovery', 'recuperação', 'break', 'pausa', 'descanso',
    'recharge', 'decompression', 'folga', 'intervalo', 'breathing room',
  ],
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function durationMin(event: CalendarEvent): number {
  return Math.max(0, toMin(event.endTime) - toMin(event.startTime))
}

function startHour(event: CalendarEvent): number {
  return parseInt(event.startTime.split(':')[0], 10)
}

function matchKw(title: string, cls: EventClass): string | null {
  // Prefer normalizedTitle (English) when available for consistent matching
  const t = title.toLowerCase()
  return KW[cls].find(k => t.includes(k)) ?? null
}

function effectiveTitle(event: CalendarEvent): string {
  return (event as CalendarEvent & { normalizedTitle?: string }).normalizedTitle ?? event.title
}

// ─── Corrections (user feedback loop) ────────────────────────────────────────

const EVENT_CLASSES = new Set<string>(Object.keys(EVENT_CLASS_LABELS))

/** Stored JSON is untrusted: only entries mapping to a known EventClass survive. */
function getCorrections(): Record<string, EventClass> {
  // Null-prototype object so keys such as "__proto__" are plain data.
  const result: Record<string, EventClass> = Object.create(null)
  try {
    const raw = localStorage.getItem('lyra_event_corrections')
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return result
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && EVENT_CLASSES.has(value)) result[key] = value as EventClass
    }
  } catch { /* fall through with whatever was valid */ }
  return result
}

export function saveCorrection(
  eventId: string,
  titlePattern: string,
  correctedClass: EventClass,
): void {
  try {
    const corrections = getCorrections()
    corrections[eventId] = correctedClass
    corrections[titlePattern.toLowerCase().trim()] = correctedClass
    localStorage.setItem('lyra_event_corrections', JSON.stringify(corrections))

    // Append to correction log (capped at 100 entries)
    type LogEntry = { ts: number; eventId: string; title: string; correction: EventClass }
    const parsedLog: unknown = JSON.parse(localStorage.getItem('lyra_correction_log') ?? '[]')
    const log: LogEntry[] = Array.isArray(parsedLog) ? (parsedLog as LogEntry[]) : []
    log.push({ ts: Date.now(), eventId, title: titlePattern, correction: correctedClass })
    localStorage.setItem('lyra_correction_log', JSON.stringify(log.slice(-100)))
  } catch { /* silent fail */ }
}

// ─── Core classifier ──────────────────────────────────────────────────────────

interface ClassScore { score: number; signals: string[] }

function scoreAllClasses(event: CalendarEvent): Record<EventClass, ClassScore> {
  const t = effectiveTitle(event).toLowerCase()
  const dur = durationMin(event)
  const hour = startHour(event)
  const attendees = event.attendees?.length ?? 0

  const s = (): ClassScore => ({ score: 0, signals: [] })
  const scores: Record<EventClass, ClassScore> = {
    'high-stakes':    s('high-stakes'),
    'deep-work':      s('deep-work'),
    'collaborative':  s('collaborative'),
    'administrative': s(),
    'social':         s('social'),
    'personal':       s('personal'),
    'travel':         s('travel'),
    'recovery':       s('recovery'),
  }

  function add(cls: EventClass, pts: number, signal: string) {
    scores[cls].score += pts
    scores[cls].signals.push(signal)
  }

  // ── HIGH-STAKES ────────────────────────────────────────────────────────────
  const hsKw = matchKw(t, 'high-stakes')
  if (hsKw)                            add('high-stakes', 3, `title:${hsKw}`)
  if (dur >= 60 && dur <= 180)         add('high-stakes', 1, `duration:${dur}min`)
  if (hour >= 9 && hour <= 17)         add('high-stakes', 1, 'time:business-hours')
  if (attendees >= 1)                  add('high-stakes', 1, `attendees:${attendees}`)

  // ── DEEP-WORK ──────────────────────────────────────────────────────────────
  const dwKw = matchKw(t, 'deep-work')
  if (dwKw)                            add('deep-work', 3, `title:${dwKw}`)
  if (attendees === 0)                 add('deep-work', 2, 'attendees:solo')
  if (dur >= 90)                       add('deep-work', 2, `duration:${dur}min`)
  else if (dur >= 60)                  add('deep-work', 1, `duration:${dur}min`)
  if (hour >= 8 && hour <= 12)         add('deep-work', 1, 'time:morning')

  // ── COLLABORATIVE ──────────────────────────────────────────────────────────
  const colKw = matchKw(t, 'collaborative')
  if (colKw)                           add('collaborative', 2, `title:${colKw}`)
  if (attendees >= 2)                  add('collaborative', 3, `attendees:${attendees}`)
  else if (attendees === 1)            add('collaborative', 1, `attendees:${attendees}`)
  if (dur >= 30 && dur <= 90)          add('collaborative', 1, `duration:${dur}min`)

  // ── ADMINISTRATIVE ─────────────────────────────────────────────────────────
  const adKw = matchKw(t, 'administrative')
  if (adKw)                            add('administrative', 3, `title:${adKw}`)
  if (dur <= 30 && attendees === 0)    add('administrative', 2, 'duration:short-solo')
  else if (dur <= 30)                  add('administrative', 1, 'duration:short')

  // ── SOCIAL ─────────────────────────────────────────────────────────────────
  const socKw = matchKw(t, 'social')
  if (socKw)                           add('social', 3, `title:${socKw}`)
  if (socKw && (hour >= 12 && hour <= 14)) add('social', 1, 'time:lunch')
  if (socKw && hour >= 18)             add('social', 1, 'time:evening')

  // ── PERSONAL ───────────────────────────────────────────────────────────────
  const perKw = matchKw(t, 'personal')
  if (perKw)                           add('personal', 3, `title:${perKw}`)
  if (perKw && attendees === 0)        add('personal', 1, 'attendees:solo')

  // ── TRAVEL ─────────────────────────────────────────────────────────────────
  const trvKw = matchKw(t, 'travel')
  if (trvKw)                           add('travel', 4, `title:${trvKw}`)

  // ── RECOVERY ───────────────────────────────────────────────────────────────
  const recKw = matchKw(t, 'recovery')
  if (recKw)                           add('recovery', 4, `title:${recKw}`)

  return scores
}

/**
 * Main classification function.
 * Returns null when confidence is 'low' (caller should treat event as unclassified).
 */
export function classifyEvent(event: CalendarEvent): EventNature | null {
  // User corrections take absolute precedence
  const corrections = getCorrections()
  const byId    = corrections[event.id]
  const byTitle = corrections[event.title.toLowerCase().trim()]

  if (byId || byTitle) {
    return {
      class:      (byId ?? byTitle) as EventClass,
      confidence: 'high',
      signals:    ['user:correction'],
      assumption: false,
    }
  }

  const scores = scoreAllClasses(event)

  // Pick winner
  const ranked = (Object.entries(scores) as Array<[EventClass, ClassScore]>)
    .sort((a, b) => b[1].score - a[1].score)

  const [winClass, winScore] = ranked[0]

  if (winScore.score === 0) return null  // low — don't classify, don't surface

  const confidence: InferenceConfidence =
    winScore.score >= 3 ? 'high' : winScore.score >= 1 ? 'medium' : 'low'

  if (confidence === 'low') return null

  return {
    class:      winClass,
    confidence,
    signals:    winScore.signals.slice(0, 3),
    assumption: confidence === 'medium',
  }
}

// ─── Suggestion engine ────────────────────────────────────────────────────────

const GENERIC_TITLES = new Set([
  'meeting', 'reunião', 'reuniao', 'call', 'sync', 'evento', 'event',
  'untitled', 'sem título', 'sem titulo', '',
])

/**
 * Returns at most ONE suggestion per event. Never fires for social/recovery/personal.
 */
export function getSuggestion(
  event: CalendarEvent,
  nature: EventNature,
  dayEvents: CalendarEvent[],
): EventSuggestion | null {
  if (nature.confidence === 'low') return null
  if (['social', 'recovery', 'personal'].includes(nature.class)) return null

  // Generic title → suggest renaming first (highest priority)
  if (GENERIC_TITLES.has(event.title.toLowerCase().trim())) {
    return {
      type: 'title',
      message: `This event has a generic title — a specific name helps LYRA read your day more accurately.`,
    }
  }

  // High-stakes with no buffer before it
  if (nature.class === 'high-stakes') {
    const sorted = dayEvents
      .filter(e => !e.isAllDay)
      .sort((a, b) => toMin(a.startTime) - toMin(b.startTime))
    const prev = sorted.filter(e => toMin(e.endTime) <= toMin(event.startTime)).slice(-1)[0]
    const bufferBefore = prev ? toMin(event.startTime) - toMin(prev.endTime) : 999

    if (bufferBefore < 15 && prev) {
      return {
        type: 'buffer',
        message: `Only ${bufferBefore}min before this — looks high-stakes. Want to add a 30-min buffer?`,
        action: { type: 'add_buffer', minutes: 30 },
      }
    }

    // No description on high-stakes
    if (!(event as CalendarEvent & { description?: string }).description) {
      return {
        type: 'description',
        message: `This looks like a high-stakes event. A brief description helps LYRA give better context before it.`,
      }
    }
  }

  // Deep-work block too short
  if (nature.class === 'deep-work') {
    const dur = durationMin(event)
    if (dur < 60) {
      return {
        type: 'duration',
        message: `This focus block is only ${dur}min — not enough for real depth. Worth extending to 90min?`,
        action: { type: 'extend_duration', minutes: 90 },
      }
    }
  }

  // Collaborative with no attendees listed
  if (nature.class === 'collaborative' && (event.attendees?.length ?? 0) === 0) {
    return {
      type: 'description',
      message: `This looks like a team event but has no attendees — adding them helps LYRA track your collaboration load.`,
    }
  }

  return null
}

// ─── Invite prompt ────────────────────────────────────────────────────────────

/**
 * Only fires for collaborative or high-stakes events at high confidence,
 * when attendee count suggests someone is missing.
 */
export function getInvitePrompt(
  event: CalendarEvent,
  nature: EventNature,
): InvitePrompt | null {
  if (nature.confidence !== 'high') return null
  if (['social', 'personal', 'recovery', 'administrative', 'travel', 'deep-work'].includes(nature.class)) return null

  const count = event.attendees?.length ?? 0

  if (nature.class === 'collaborative' && count <= 1) {
    return { prompt: 'Should someone else be in this?', eventId: event.id }
  }

  if (nature.class === 'high-stakes' && count === 0) {
    return { prompt: 'Should someone else be in this?', eventId: event.id }
  }

  return null
}

// ─── Bulk enrichment (called by rules engine entry point) ─────────────────────

/**
 * Enriches a list of events with nature classifications.
 * Returns new event objects — originals are not mutated.
 */
export function enrichEvents(
  events: CalendarEvent[],
): Array<CalendarEvent & { nature?: EventNature }> {
  return events.map(event => {
    const nature = classifyEvent(event)
    return nature ? { ...event, nature } : { ...event }
  })
}
