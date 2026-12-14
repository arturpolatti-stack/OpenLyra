/**
 * Batch 5 against a model, two ways. Batch 5 uses the owner's 10 labels, not the
 * engine's 8 classes (see holdout5.ts), so one comparison is not enough:
 *
 * 1. Roles: the model picks from the engine's 8 classes and is scored, next to the
 *    classifier, on the 5 labels that have an engine class of the same meaning.
 *    Same rows, same labels, same neutral slot (0 attendees, 10:00-11:00).
 * 2. Domains: the model picks from the owner's 10 labels. The engine cannot answer
 *    these at all, so this only shows what a model would do with that taxonomy.
 *
 * The model calls are opt-in and live in llm.eval.test.ts; everything here is
 * tested with a fake model.
 */

import type { CorpusRow } from './corpus'
import { BATCH5_SCORED, HOLDOUT5 } from './holdout5'
import { compareWithModel, type Ask, type Comparison } from './llmCompare'

const NEUTRAL_SLOT = '10:00-11:00'

/** Batch 5 as engine-class rows, for the 5 labels that map to an engine class. */
export function batch5RoleRows(): CorpusRow[] {
  return HOLDOUT5.filter(([, , label]) => label in BATCH5_SCORED).map(
    ([, title, label]) => [title, 0, NEUTRAL_SLOT, BATCH5_SCORED[label]!] as const,
  )
}

export function compareRoles(ask: Ask, batchSize = 40): Promise<Comparison> {
  return compareWithModel(batch5RoleRows(), ask, batchSize)
}

export const BATCH5_LABELS = [...new Set(HOLDOUT5.map(r => r[2]))].sort()

export function buildDomainPrompt(
  titles: readonly string[],
  labels: readonly string[] = BATCH5_LABELS,
): string {
  return [
    'Classify each calendar event title into exactly one label, as the person who owns the calendar would.',
    `Labels: ${labels.join(', ')}.`,
    'If you cannot tell from the title, answer "unknown".',
    'Answer with one line per title, in order, as `<number>: <label>`. Nothing else.',
    '',
    ...titles.map((t, i) => `${i + 1}. "${t}"`),
  ].join('\n')
}

/** Reads `<n>: <label>`. Missing, repeated or invalid answers become null. */
export function parseDomainAnswer(
  text: string,
  count: number,
  labels: readonly string[] = BATCH5_LABELS,
): (string | null)[] {
  const out: (string | null)[] = Array(count).fill(null)
  const seen = new Set<number>()
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+)\s*[:.)-]\s*([a-z-]+)\s*$/i.exec(line)
    if (!m) continue
    const i = Number(m[1]) - 1
    if (i < 0 || i >= count || seen.has(i)) continue
    seen.add(i)
    const label = m[2].toLowerCase()
    out[i] = labels.includes(label) ? label : null
  }
  return out
}

export interface DomainScore {
  total: number
  right: number
  wrong: number
  /** "unknown", missing or invalid. */
  unanswered: number
  perLabel: Record<string, { n: number; right: number; wrong: number; unanswered: number }>
}

export function scoreDomains(expected: readonly string[], got: readonly (string | null)[]): DomainScore {
  const s: DomainScore = { total: expected.length, right: 0, wrong: 0, unanswered: 0, perLabel: {} }
  expected.forEach((label, i) => {
    const row = (s.perLabel[label] ??= { n: 0, right: 0, wrong: 0, unanswered: 0 })
    row.n++
    if (got[i] === label) {
      s.right++
      row.right++
    } else if (got[i] === null) {
      s.unanswered++
      row.unanswered++
    } else {
      s.wrong++
      row.wrong++
    }
  })
  return s
}

export async function modelOnDomains(ask: Ask, batchSize = 50): Promise<DomainScore> {
  const titles = HOLDOUT5.map(r => r[1])
  const got: (string | null)[] = []
  for (let i = 0; i < titles.length; i += batchSize) {
    const batch = titles.slice(i, i + batchSize)
    got.push(...parseDomainAnswer(await ask(buildDomainPrompt(batch)), batch.length))
  }
  return scoreDomains(
    HOLDOUT5.map(r => r[2]),
    got,
  )
}
