import type { CalendarEvent, EventClass, InferenceConfidence } from '../types'
import type { Language } from '../calendarPreScan'
import { preScanWeek } from '../calendarPreScan'
import { classifyEvent } from '../eventInference'
import { CORPUS, type CorpusRow } from './corpus'

export interface Outcome {
  row: CorpusRow
  got: EventClass | null
  confidence: InferenceConfidence | null
  /** First language the pre-scan detected in the title ('unknown' when none). */
  language: Language | 'unknown'
}

export function toEvent(row: CorpusRow, index: number): CalendarEvent {
  const [title, attendees, time] = row
  const [startTime, endTime] = time.split('-')
  return {
    id: `c${index}`,
    title,
    date: '2026-06-02',
    startTime,
    endTime,
    location: null,
    attendees: Array.from({ length: attendees }, (_, i) => `p${i}@example.com`),
  }
}

/** Runs each row through the same pre-scan + classifier the engine uses. */
export function classifyCorpus(rows: readonly CorpusRow[] = CORPUS): Outcome[] {
  const events = rows.map(toEvent)
  const scanned = new Map(preScanWeek(events).events.map(e => [e.eventId, e]))
  return rows.map((row, i) => {
    const scan = scanned.get(events[i].id)
    const nature = classifyEvent({ ...events[i], normalizedTitle: scan?.normalizedTitle })
    return {
      row,
      got: nature?.class ?? null,
      confidence: nature?.confidence ?? null,
      language: scan?.detectedLanguages[0] ?? 'unknown',
    }
  })
}

export interface Report {
  total: number
  correct: number
  accuracy: number
  /** Wrong AND high confidence: the only kind that can reach the person as a confident mistake. */
  confidentMistakes: Outcome[]
  mistakes: Outcome[]
  /** Mistakes where the classifier said nothing. Staying silent is safer than a wrong class. */
  unclassified: Outcome[]
  /** Wrong class stated: the kind of mistake that can reach the person. */
  wrongClass: Outcome[]
  perClass: Record<string, { precision: number; recall: number; support: number }>
  /** Accuracy by detected title language: shows where the English keyword list leaks. */
  perLanguage: Record<string, { accuracy: number; support: number }>
}

export function summarize(outcomes: Outcome[]): Report {
  const mistakes = outcomes.filter(o => o.got !== o.row[3])
  const classes = [...new Set(outcomes.map(o => o.row[3]))]
  const perClass: Report['perClass'] = {}
  for (const cls of classes) {
    const support = outcomes.filter(o => o.row[3] === cls).length
    const predicted = outcomes.filter(o => o.got === cls).length
    const hits = outcomes.filter(o => o.got === cls && o.row[3] === cls).length
    perClass[cls] = { precision: predicted ? hits / predicted : 1, recall: hits / support, support }
  }
  const perLanguage: Report['perLanguage'] = {}
  for (const lang of new Set(outcomes.map(o => o.language))) {
    const rows = outcomes.filter(o => o.language === lang)
    perLanguage[lang] = {
      accuracy: rows.filter(o => o.got === o.row[3]).length / rows.length,
      support: rows.length,
    }
  }
  return {
    total: outcomes.length,
    correct: outcomes.length - mistakes.length,
    accuracy: (outcomes.length - mistakes.length) / outcomes.length,
    confidentMistakes: mistakes.filter(o => o.confidence === 'high'),
    mistakes,
    unclassified: mistakes.filter(o => o.got === null),
    wrongClass: mistakes.filter(o => o.got !== null),
    perClass,
    perLanguage,
  }
}
