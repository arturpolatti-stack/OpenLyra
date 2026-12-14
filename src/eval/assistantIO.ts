/**
 * Taking the assistant test to an assistant that is not reachable by API (for example a
 * custom GPT in a chat window): write one prompt per case, paste each answer back, score
 * them with the same code the live run uses.
 *
 *   exportPrompts(cases)        a JSON file of prompts. It holds the id and the prompt, nothing
 *                               else: no right answer, no `why`. The prompt already says what
 *                               the assistant needs to know.
 *   importAnswers(text, cases)  reads the answers file and checks it against the cases
 *   runImported(cases, result)  scores them (throws while there are errors)
 *
 * Ids are the only thing that ties an answer to a case, so they must not give the answer
 * away: `L07`, not `none-fits`. `exportPrompts` refuses ids that read like words.
 *
 * Answers file: `{"answers": [{"id": "L01", "answer": "<the reply, pasted as is>"}]}` or, for
 * a choice you already read yourself, `{"id": "L01", "choice": 2}` / `{"id": "L01", "choice": null}`.
 * A top-level array of entries also works.
 *
 * What the importer does with problems:
 *   errors   stop the scoring: the file is not JSON or not in this shape, an entry has no id
 *            or both/neither of `answer` and `choice`, an id appears twice (it will not pick
 *            one for you), an id is not in the cases, a case has no answer
 *   invalid  an answer that cannot be read (no choice in it, a number outside the list, a
 *            `choice` that is not a whole number or null). It is scored as an unreadable
 *            answer, a correction. It is never turned into "none".
 */

import {
  buildAssistantPrompt,
  parseAssistantAnswer,
  runAnswers,
  type Choice,
  type PreparedCase,
  type Run,
} from './assistantTest'

const NEUTRAL_ID = /^[A-Za-z]{1,3}-?\d+$/

export function exportPrompts(cases: readonly PreparedCase[]): string {
  const bad = cases.filter(c => !NEUTRAL_ID.test(c.id)).map(c => c.id)
  if (bad.length > 0) {
    throw new Error(
      `ids that could give the answer away (use L01, L02, ...): ${bad.join(', ')}. The prompts file is what the assistant sees.`,
    )
  }
  const dup = cases.map(c => c.id).filter((id, i, all) => all.indexOf(id) !== i)
  if (dup.length > 0) throw new Error(`duplicate case ids: ${[...new Set(dup)].join(', ')}`)
  return JSON.stringify(
    {
      instructions:
        'Open a new conversation for each prompt, paste only its text, and copy the reply as is into the answers file: {"answers": [{"id": "<id>", "answer": "<the reply>"}]}.',
      prompts: cases.map(c => ({ id: c.id, prompt: buildAssistantPrompt(c) })),
    },
    null,
    2,
  )
}

export interface ImportResult {
  answers: Map<string, Choice>
  /** Problems that stop the scoring. */
  errors: string[]
  /** Ids whose answer could not be read: scored as an unreadable answer. */
  invalid: string[]
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

export function importAnswers(text: string, cases: readonly PreparedCase[]): ImportResult {
  const result: ImportResult = { answers: new Map(), errors: [], invalid: [] }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    result.errors.push(`the answers file is not valid JSON (${e instanceof Error ? e.message : String(e)})`)
    return result
  }
  const entries = Array.isArray(data) ? data : isRecord(data) ? data.answers : undefined
  if (!Array.isArray(entries)) {
    result.errors.push('expected {"answers": [...]} or a list of {"id", "answer"} entries')
    return result
  }

  const known = new Map(cases.map(c => [c.id, c]))
  const seen = new Map<string, number>()
  entries.forEach((entry, i) => {
    if (!isRecord(entry)) return void result.errors.push(`entry ${i + 1} is not an object`)
    if (typeof entry.id !== 'string' || entry.id === '') {
      return void result.errors.push(`entry ${i + 1} has no id`)
    }
    seen.set(entry.id, (seen.get(entry.id) ?? 0) + 1)
  })

  entries.forEach((entry, i) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id === '') return
    const id = entry.id
    const c = known.get(id)
    if (!c) return void result.errors.push(`unknown id "${id}" (entry ${i + 1}): no such case`)
    if ((seen.get(id) ?? 0) > 1) return // reported once below
    const hasAnswer = 'answer' in entry
    const hasChoice = 'choice' in entry
    if (hasAnswer === hasChoice) {
      return void result.errors.push(
        `entry "${id}" must have exactly one of "answer" (the reply) or "choice"`,
      )
    }
    let choice: Choice
    if (hasAnswer) {
      choice =
        typeof entry.answer === 'string' ? parseAssistantAnswer(entry.answer, c.slots.length) : 'invalid'
    } else {
      const v = entry.choice
      choice =
        v === null
          ? null
          : typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= c.slots.length
            ? v
            : 'invalid'
    }
    if (choice === 'invalid') result.invalid.push(id)
    result.answers.set(id, choice)
  })

  for (const [id, n] of seen) {
    if (n > 1 && known.has(id))
      result.errors.push(`duplicate id "${id}" (${n} entries): keep one and remove the others`)
  }
  const missing = cases.filter(c => !seen.has(c.id)).map(c => c.id)
  if (missing.length > 0) result.errors.push(`no answer for: ${missing.join(', ')}`)
  return result
}

/** Scores imported answers with the same code as the live run. Throws while the file has errors. */
export function runImported(cases: readonly PreparedCase[], imported: ImportResult): Run {
  if (imported.errors.length > 0) throw new Error(`answers not scored:\n- ${imported.errors.join('\n- ')}`)
  return runAnswers(cases, imported.answers)
}
