/**
 * LYRA Calendar Pre-Scan
 * Runs before inference or rule evaluation. First thing the engine sees.
 *
 * Responsibilities:
 *   1. Detect which languages appear in event titles across the week
 *   2. Count attendees per event and unique attendees across the week
 *   3. Produce a normalized (English) title for each event so the engine
 *      works with consistent vocabulary regardless of input language
 */

import type { CalendarEvent } from './rulesEngine'

// tinyld: lightweight statistical language detector used as fallback
// when keyword matching returns 'unknown'. Handles short strings well.
let tinyldDetect: ((text: string) => string) | null = null
try {
  // Dynamic import so the app still loads if tinyld isn't installed
  import('tinyld').then(m => { tinyldDetect = m.detect }).catch(() => {})
} catch { /* optional dependency */ }

// ─── Types ────────────────────────────────────────────────────────────────────

export type Language = 'en' | 'pt' | 'es' | 'fr' | 'de' | 'it' | 'unknown'

export interface EventPreScan {
  eventId: string
  attendeeCount: number
  detectedLanguages: Language[]
  normalizedTitle: string   // engine-facing; original title unchanged in the event
}

export interface WeekPreScan {
  totalEvents: number
  uniqueAttendees: number
  allLanguages: Language[]      // all languages detected across the week
  dominantLanguage: Language    // most frequent
  events: EventPreScan[]
}

// ─── Language signal banks ────────────────────────────────────────────────────
// High-specificity terms only — words that strongly indicate a language
// and are unlikely to appear in other languages as false positives.

const LANG_SIGNALS: Record<Exclude<Language, 'unknown'>, string[]> = {
  pt: [
    'reunião', 'reuniao', 'alinhamento', 'almoço', 'almoco', 'jantar',
    'apresentação', 'apresentacao', 'lançamento', 'lancamento',
    'assinatura', 'contrato', 'aprovação', 'aprovacao', 'planejamento',
    'trimestral', 'confraternização', 'confraternizacao', 'orçamento',
    'orcamento', 'revisão', 'revisao', 'entrevista', 'treino', 'academia',
    'médico', 'medico', 'dentista', 'viagem', 'aeroporto', 'embarque',
    'chegada', 'partida', 'foco', 'pausa', 'descanso', 'folga',
  ],
  es: [
    'reunión', 'reunion', 'presentación', 'presentacion', 'almuerzo',
    'planificación', 'planificacion', 'aprobación', 'aprobacion',
    'lanzamiento', 'presupuesto', 'revisión', 'viaje', 'aeropuerto',
    'llegada', 'salida', 'descanso', 'entrevista',
  ],
  fr: [
    'réunion', 'déjeuner', 'présentation', 'planification', 'lancement',
    'approbation', 'trimestriel', 'révision', 'entretien', 'budget',
    'voyage', 'aéroport', 'arrivée', 'départ', 'repos',
  ],
  de: [
    'besprechung', 'mittagessen', 'präsentation', 'planung', 'genehmigung',
    'einführung', 'quartalsbericht', 'überprüfung', 'vorstellungsgespräch',
    'reise', 'flughafen', 'ankunft', 'abfahrt', 'erholung',
  ],
  it: [
    'riunione', 'pranzo', 'presentazione', 'pianificazione', 'approvazione',
    'lancio', 'trimestrale', 'revisione', 'colloquio', 'viaggio',
    'aeroporto', 'arrivo', 'partenza', 'riposo',
  ],
  en: [
    'standup', 'stand-up', 'all hands', 'allhands', 'town hall', 'townhall',
    'kickoff', 'kick-off', 'retrospective', 'onboarding', 'offboarding',
    'workshop', 'briefing', 'debrief', 'check-in', 'check-out',
    'sprint', 'deep work', 'focus block', 'workout', 'commute',
  ],
}

// ─── Normalization map ────────────────────────────────────────────────────────
// Maps non-English phrases → English equivalents.
// Applied in order; use the most specific patterns first.

const NORMALIZE_MAP: Array<[RegExp, string]> = [
  // PT → EN
  [/\breunião\b|\breuniao\b/gi, 'meeting'],
  [/\balinhamento\b/gi, 'alignment'],
  [/\bapresentação\b|\bapresentacao\b/gi, 'presentation'],
  [/\blançamento\b|\blancamento\b/gi, 'launch'],
  [/\bplanejamento\b/gi, 'planning'],
  [/\bassinatura\b/gi, 'signing'],
  [/\bcontrato\b/gi, 'contract'],
  [/\balmoço\b|\balmoco\b/gi, 'lunch'],
  [/\bjantar\b/gi, 'dinner'],
  [/\btreino\b|\bmusculação\b|\bmusculacao\b/gi, 'workout'],
  [/\bacademia\b/gi, 'gym'],
  [/\bviagem\b/gi, 'trip'],
  [/\baeroporto\b/gi, 'airport'],
  [/\bembarque\b/gi, 'boarding'],
  [/\bchegada\b/gi, 'arrival'],
  [/\bpartida\b/gi, 'departure'],
  [/\bmédico\b|\bmedico\b|\bconsulta\b|\bexame\b/gi, 'doctor appointment'],
  [/\bdentista\b/gi, 'dentist appointment'],
  [/\btrimestral\b/gi, 'quarterly'],
  [/\brevisão\b|\brevisao\b/gi, 'review'],
  [/\borçamento\b|\borcamento\b/gi, 'budget'],
  [/\bpausa\b|\bdescanso\b|\bfolga\b|\brecuperação\b|\brecuperacao\b/gi, 'rest break'],
  [/\bfoco\b|\bbloco de foco\b/gi, 'focus block'],
  [/\btarefas\b/gi, 'tasks'],
  [/\brelatório\b|\brelatorio\b/gi, 'report'],
  // ES → EN
  [/\breunión\b|\breunion\b/gi, 'meeting'],
  [/\balmuerzo\b/gi, 'lunch'],
  [/\bpresentación\b|\bpresentacion\b/gi, 'presentation'],
  [/\blanzamiento\b/gi, 'launch'],
  [/\bplanificación\b|\bplanificacion\b/gi, 'planning'],
  [/\bpresupuesto\b/gi, 'budget'],
  [/\bviaje\b/gi, 'trip'],
  [/\baereopuerto\b/gi, 'airport'],
  [/\bdescano\b|\bdescanso\b/gi, 'rest break'],
  // FR → EN
  [/\bréunion\b/gi, 'meeting'],
  [/\bdéjeuner\b/gi, 'lunch'],
  [/\bprésentaion\b|\bprésentation\b/gi, 'presentation'],
  [/\blancement\b/gi, 'launch'],
  [/\bplanification\b/gi, 'planning'],
  [/\bvoyage\b/gi, 'trip'],
  [/\baéroport\b/gi, 'airport'],
  [/\brepos\b/gi, 'rest break'],
  // DE → EN
  [/\bbesprechung\b/gi, 'meeting'],
  [/\bmittagessen\b/gi, 'lunch'],
  [/\bpräsentation\b/gi, 'presentation'],
  [/\bplanung\b/gi, 'planning'],
  [/\bflughafen\b/gi, 'airport'],
  [/\berholung\b/gi, 'rest break'],
  // IT → EN
  [/\briunione\b/gi, 'meeting'],
  [/\bpranzo\b/gi, 'lunch'],
  [/\bpianificazione\b/gi, 'planning'],
  [/\baeroporto\b/gi, 'airport'],
  [/\briposo\b/gi, 'rest break'],
]

// ─── Core functions ───────────────────────────────────────────────────────────

const SUPPORTED_LANGUAGES = new Set<Language>(['en', 'pt', 'es', 'fr', 'de', 'it'])

function detectLanguages(title: string): Language[] {
  const lower = title.toLowerCase()
  const found: Language[] = []

  for (const [lang, signals] of Object.entries(LANG_SIGNALS) as Array<[Language, string[]]>) {
    if (signals.some(s => lower.includes(s))) found.push(lang)
  }

  if (found.length > 0) return [...new Set(found)]

  // Fallback: tinyld statistical detection for titles with no keyword signals
  if (tinyldDetect && title.length >= 4) {
    const detected = tinyldDetect(title) as string
    if (SUPPORTED_LANGUAGES.has(detected as Language)) {
      return [detected as Language]
    }
  }

  return ['unknown']
}

function normalizeTitle(title: string): string {
  let result = title
  for (const [pattern, replacement] of NORMALIZE_MAP) {
    result = result.replace(pattern, replacement)
  }
  return result
}

// ─── Entry points ─────────────────────────────────────────────────────────────

/**
 * Synchronous pre-scan using the local regex fallback.
 * Used when a model call is not available (tests, offline, SSR).
 */
export function preScanWeek(events: CalendarEvent[]): WeekPreScan {
  const scanned: EventPreScan[] = events.map(e => ({
    eventId: e.id,
    attendeeCount: e.attendees?.length ?? 0,
    detectedLanguages: detectLanguages(e.title),
    normalizedTitle: normalizeTitle(e.title),
  }))

  const uniqueAttendees = new Set(events.flatMap(e => e.attendees ?? [])).size

  // Tally language frequencies
  const langCounts = new Map<Language, number>()
  for (const { detectedLanguages } of scanned) {
    for (const l of detectedLanguages) {
      langCounts.set(l, (langCounts.get(l) ?? 0) + 1)
    }
  }

  const allLanguages = ([...langCounts.keys()] as Language[]).filter(l => l !== 'unknown')
  const dominantLanguage: Language =
    ([...langCounts.entries()] as Array<[Language, number]>)
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'

  return {
    totalEvents: events.length,
    uniqueAttendees,
    allLanguages: allLanguages.length > 0 ? allLanguages : ['unknown'],
    dominantLanguage,
    events: scanned,
  }
}

function buildWeekPreScan(events: CalendarEvent[], normalizedTitles: string[]): WeekPreScan {
  const scanned: EventPreScan[] = events.map((e, i) => ({
    eventId: e.id,
    attendeeCount: e.attendees?.length ?? 0,
    detectedLanguages: detectLanguages(e.title),
    normalizedTitle: normalizedTitles[i] ?? normalizeTitle(e.title),
  }))

  const uniqueAttendees = new Set(events.flatMap(e => e.attendees ?? [])).size

  const langCounts = new Map<Language, number>()
  for (const { detectedLanguages } of scanned) {
    for (const l of detectedLanguages) {
      langCounts.set(l, (langCounts.get(l) ?? 0) + 1)
    }
  }

  const allLanguages = ([...langCounts.keys()] as Language[]).filter(l => l !== 'unknown')
  const dominantLanguage: Language =
    ([...langCounts.entries()] as Array<[Language, number]>)
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown'

  return {
    totalEvents: events.length,
    uniqueAttendees,
    allLanguages: allLanguages.length > 0 ? allLanguages : ['unknown'],
    dominantLanguage,
    events: scanned,
  }
}

/**
 * Async pre-scan: calls /api/normalize for model-quality translation,
 * falls back to local regex if the endpoint is unavailable.
 */
export async function preScanWeekAsync(
  events: CalendarEvent[],
  backendUrl = '/api/normalize',
  authToken?: string,
): Promise<WeekPreScan> {
  const titles = events.map(e => e.title)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (authToken) headers.Authorization = `Bearer ${authToken}`

  try {
    const res = await fetch(backendUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ titles }),
    })

    if (res.ok) {
      const data = await res.json() as { normalized?: string[] }
      const normalized = data.normalized ?? []
      if (normalized.length === titles.length) {
        return buildWeekPreScan(events, normalized)
      }
    }
  } catch { /* network error — fall through to local fallback */ }

  // Fallback: regex-based normalization
  return buildWeekPreScan(events, titles.map(normalizeTitle))
}
