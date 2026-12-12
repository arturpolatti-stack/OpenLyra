/**
 * Head-to-head: the rule classifier against a language model, on the same rows.
 *
 * The question this answers is the one the keyword work cannot: on titles nobody
 * tuned for, how much recall does the engine give up against simply asking a
 * model? It needs a model call, so it is opt-in (see llm.eval.test.ts) and the
 * pieces here (prompt, parsing, scoring) are tested with a fake model.
 *
 * The model sees what the engine sees: title, attendee count, time range.
 */

import { EVENT_CLASSES, type EventClass } from '../types'
import type { CorpusRow } from './corpus'
import { classifyCorpus } from './evaluate'

/** Sends one prompt, returns the model's text. The caller owns keys and network. */
export type Ask = (prompt: string) => Promise<string>

export function buildPrompt(rows: readonly CorpusRow[]): string {
  const lines = rows.map(
    ([title, attendees, time], i) => `${i + 1}. "${title}" | ${attendees} attendees | ${time}`,
  )
  return [
    'Classify each calendar event into exactly one class, as a person would label it for scheduling.',
    `Classes: ${EVENT_CLASSES.join(', ')}.`,
    'If you cannot tell from the title, attendees and time, answer "unknown".',
    'Answer with one line per event, in order, as `<number>: <class>`. Nothing else.',
    '',
    ...lines,
  ].join('\n')
}

/** Reads `<n>: <class>` lines. Missing, repeated or invalid answers become null. */
export function parseAnswer(text: string, count: number): (EventClass | null)[] {
  const out: (EventClass | null)[] = Array(count).fill(null)
  const seen = new Set<number>()
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+)\s*[:.)-]\s*([a-z-]+)\s*$/i.exec(line)
    if (!m) continue
    const i = Number(m[1]) - 1
    const cls = m[2].toLowerCase()
    if (i < 0 || i >= count || seen.has(i)) continue
    seen.add(i)
    out[i] = (EVENT_CLASSES as readonly string[]).includes(cls) ? (cls as EventClass) : null
  }
  return out
}

export interface Comparison {
  total: number
  engineCorrect: number
  modelCorrect: number
  /** Engine said a wrong class (not silence). */
  engineWrong: number
  modelWrong: number
  /** Rows only one of them got right. */
  onlyEngine: number
  onlyModel: number
  both: number
  neither: number
}

export function compare(rows: readonly CorpusRow[], model: readonly (EventClass | null)[]): Comparison {
  const engine = classifyCorpus(rows)
  const c: Comparison = {
    total: rows.length,
    engineCorrect: 0,
    modelCorrect: 0,
    engineWrong: 0,
    modelWrong: 0,
    onlyEngine: 0,
    onlyModel: 0,
    both: 0,
    neither: 0,
  }
  rows.forEach((row, i) => {
    const expected = row[3]
    const e = engine[i].got
    const m = model[i]
    if (e === expected) c.engineCorrect++
    else if (e !== null) c.engineWrong++
    if (m === expected) c.modelCorrect++
    else if (m !== null) c.modelWrong++
    if (e === expected && m === expected) c.both++
    else if (e === expected) c.onlyEngine++
    else if (m === expected) c.onlyModel++
    else c.neither++
  })
  return c
}

export async function compareWithModel(
  rows: readonly CorpusRow[],
  ask: Ask,
  batchSize = 40,
): Promise<Comparison> {
  const answers: (EventClass | null)[] = []
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize)
    answers.push(...parseAnswer(await ask(buildPrompt(batch)), batch.length))
  }
  return compare(rows, answers)
}
