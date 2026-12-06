/**
 * Every keyword / pattern list used by the engine, in one place.
 * Matching is case-insensitive substring unless noted otherwise.
 */

import type { EventClass, Language } from './types'

// ─── Rule-level classification (rules) ──────────────────────────────────────

export const FOCUS_KEYWORDS = [
  'foco', 'focus', 'deep work', 'deep-work', 'concentra', 'trabalho profundo',
  'bloco', 'block', 'protected', 'solo', 'coding', 'writing', 'reading',
]

export const STAKES_KEYWORDS = [
  'interview', 'entrevista',
  'presentation', 'apresentação', 'apresentacao', 'pitch',
  'review', 'revisão', 'revisao',
  'doctor', 'médico', 'medico', 'dentist', 'dentista',
  'flight', 'voo', 'boarding',
  'investor', 'investidor',
  'client', 'cliente',
  'budget', 'orçamento', 'orcamento',
  // Extended: executive and deal-level signals
  'ceo', 'cto', 'cfo', 'board', 'diretoria',
  'demo', 'série', 'serie', 'rodada', 'fundo',
  'due diligence', 'term sheet',
]

// Context-dependent stakes: only high-stakes when at an external location or cross-domain attendees
export const CONTEXTUAL_STAKES_KEYWORDS = ['workshop', 'planning', 'planejamento']

export const LIFE_KEYWORDS = [
  'jantar', 'dinner', 'almoço', 'almoco', 'lunch', 'brunch',
  'academia', 'gym', 'pilates', 'yoga', 'corrida', 'run', 'running',
  'personal', 'pessoal', 'família', 'familia', 'family',
]

export const FREE_KEYWORDS = ['free', 'livre', 'disponível', 'disponivel', 'bloqueio', 'blocked']
export const MEETING_KEYWORDS = ['reunião', 'reuniao', 'meeting', 'call', 'sync', 'standup', '1:1', '1on1', 'review']

// ─── Event-nature inference ─────────────────────────────────────────────────

export const INFERENCE_KEYWORDS: Record<EventClass, string[]> = {
  'high-stakes': [
    'investor', 'investidor', 'pitch', 'board', 'fundraise', 'fundraising',
    'due diligence', 'signing', 'assinatura', 'contrato', 'contract',
    'launch', 'lançamento', 'demo day', 'performance review', 'avaliação',
    'approval', 'aprovação', 'legal', 'compliance', 'ceo', 'cto', 'coo', 'cfo',
    'presentation', 'apresentação', 'apresentacao', 'entrevista', 'interview',
    'entretien', 'colloquio', 'vorstellungsgespräch',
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
    'expense', 'despesa', 'tarefas', 'tasks', 'to-do', 'todo', 'notas fiscais',
    'atualizar', 'update status', 'relatório', 'relatorio', 'report',
    'paperwork', 'burocracia', 'filing', 'archiving',
  ],
  'social': [
    'jantar', 'dinner', 'almoço', 'almoco', 'lunch', 'brunch', 'lanche',
    'happy hour', 'drinks', 'café', 'coffee', 'catch up', 'catch-up',
    'networking', 'celebração', 'celebration', 'aniversário', 'birthday', 'book club',
    'confraternização', 'team lunch', 'team dinner',
  ],
  'personal': [
    'academia', 'gym', 'crossfit', 'pilates', 'yoga', 'corrida', 'run',
    'treino', 'workout', 'spinning', 'natação', 'swim', 'musculação',
    'médico', 'medico', 'doctor', 'dentist', 'dentista',
    'therapy', 'terapeuta', 'psicólogo', 'psicologa', 'consulta', 'exame',
    'pessoal', 'personal', 'família', 'familia', 'family',
    'terapia', 'haircut', 'cabelo', 'running', 'jog', 'kids', 'dog',
  ],
  'travel': [
    'gru', 'cgh', 'sdu', 'gig', 'aeroporto', 'airport', 'flight', 'voo',
    'embarque', 'boarding', 'check-in', 'hotel', 'transfer', 'shuttle',
    'uber para', 'taxi', 'viagem', 'trip', 'partida', 'chegada', 'arrival',
    'departure', 'onibus', 'ônibus', 'trem', 'train',
  ],
  'recovery': [
    'rest', 'recovery', 'recuperação', 'break', 'pausa', 'descanso',
    'recharge', 'decompression', 'folga', 'intervalo', 'breathing room',
  ],
}

// ─── Language signal banks ────────────────────────────────────────────────────
// High-specificity terms only — words that strongly indicate a language
// and are unlikely to appear in other languages as false positives.

export const LANG_SIGNALS: Record<Exclude<Language, 'unknown'>, string[]> = {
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

export const NORMALIZE_MAP: Array<[RegExp, string]> = [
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
  [/\baeropuerto\b/gi, 'airport'],
  [/\bdescanso\b/gi, 'rest break'],
  // FR → EN
  [/\bréunion\b/gi, 'meeting'],
  [/\bdéjeuner\b/gi, 'lunch'],
  [/\bprésentation\b/gi, 'presentation'],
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

// ─── Immovability ──────────────────────────────────────────────────────────

// Title patterns that carry a strong institutional prior — almost always fixed.
export const HARDCODED_IMMOVABLE_PATTERNS: string[] = [
  'all hands', 'all-hands', 'allhands',
  'town hall', 'townhall',
  'board meeting', 'board review', 'board call',
  'company meeting', 'company all hands',
  'investor meeting', 'investor update', 'investor call',
  'annual review', 'performance review', 'avaliação anual', 'revisão anual',
  'demo day', 'launch event', 'lançamento',
  'earnings call', 'earnings review',
  'quarterly business review', 'qbr',
  // PT equivalents
  'reunião geral', 'reuniao geral',
  'assembleia',
  'reunião de diretoria', 'reuniao de diretoria',
  'reunião com investidor', 'reuniao com investidor',
  'revisão de desempenho', 'revisao de desempenho',
]


// ─── Suggestions ───────────────────────────────────────────────────────────

/** Titles too generic to tell Lyra anything (compared whole, lowercased). */
export const GENERIC_TITLES: ReadonlySet<string> = new Set([
  'meeting', 'reunião', 'reuniao', 'call', 'sync', 'evento', 'event',
  'untitled', 'sem título', 'sem titulo', '',
])
