/**
 * Words the person has taught the classifier.
 *
 * An exact correction ("Padel with Ana" is social) only helps the same title.
 * Words generalise it: when the person has corrected several different titles
 * containing "padel" to social, a new "Padel Thursday" is social too.
 *
 * Learning reads the correction log (capped, one entry per correction), so
 * the amount of evidence is bounded and a single stray correction never
 * becomes a rule: a word needs support from at least two distinct titles that
 * agree on one class.
 */

import { EVENT_CLASSES, type EventClass } from './types'
import { getStorage } from './storage'
import { correctionTitleKey } from './corrections'

const LOG_KEY = 'lyra_correction_log'

/** Distinct corrected titles a word needs before it is trusted. */
export const MIN_WORD_SUPPORT = 2
/** Support at which a learned word may overrule built-in title evidence. */
export const OVERRULE_SUPPORT = 3
/** Share of a word's titles that must agree on a class. */
const MIN_AGREEMENT = 0.8
const MIN_WORD_LENGTH = 4

// Function words that carry no class information, in the languages the engine supports.
const STOPWORDS = new Set([
  'with',
  'from',
  'this',
  'that',
  'your',
  'about',
  'call',
  'meeting',
  'reunião',
  'reuniao',
  'para',
  'com',
  'sobre',
  'entre',
  'depois',
  'antes',
  'hoje',
  'amanhã',
  'amanha',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'segunda',
  'terça',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
  'sabado',
  'domingo',
])

export interface LearnedWord {
  class: EventClass
  /** Distinct corrected titles that contain the word and agree on the class. */
  support: number
}

export type LearnedWords = ReadonlyMap<string, LearnedWord>

const isEventClass = (v: unknown): v is EventClass =>
  typeof v === 'string' && (EVENT_CLASSES as readonly string[]).includes(v)

export function titleWords(title: string): string[] {
  const words = title.toLowerCase().match(/\p{L}[\p{L}\p{N}'’-]*/gu) ?? []
  return [...new Set(words.filter(w => w.length >= MIN_WORD_LENGTH && !STOPWORDS.has(w)))]
}

/** Reads the correction log; the newest correction of a title wins. Stored JSON is untrusted. */
function correctedTitles(): Map<string, EventClass> {
  const titles = new Map<string, EventClass>()
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(LOG_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return titles
    for (const entry of parsed) {
      if (typeof entry !== 'object' || entry === null) continue
      const { title, correction } = entry as { title?: unknown; correction?: unknown }
      if (typeof title === 'string' && isEventClass(correction)) {
        titles.set(correctionTitleKey(title), correction) // re-set keeps the newest class
      }
    }
  } catch {
    /* unreadable log: nothing learned */
  }
  return titles
}

/** The person's corrected titles with the class they gave, oldest first (lower-cased titles). */
export function correctedExamples(): { title: string; class: EventClass }[] {
  return [...correctedTitles()].map(([title, cls]) => ({ title, class: cls }))
}

/**
 * Words that exactly one corrected title has taught so far (`MIN_WORD_SUPPORT` is two): one more
 * answer on a title with the same word makes the word count. Lets Lyra ask the right next question.
 */
export function loadSingleSupportWords(): ReadonlySet<string> {
  const counts = new Map<string, number>()
  for (const title of correctedTitles().keys()) {
    for (const word of titleWords(title)) counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  return new Set([...counts].filter(([, n]) => n === 1).map(([word]) => word))
}

export function loadLearnedWords(): LearnedWords {
  const tally = new Map<string, Map<EventClass, number>>()
  for (const [title, cls] of correctedTitles()) {
    for (const word of titleWords(title)) {
      const byClass = tally.get(word) ?? new Map<EventClass, number>()
      byClass.set(cls, (byClass.get(cls) ?? 0) + 1)
      tally.set(word, byClass)
    }
  }
  const learned = new Map<string, LearnedWord>()
  for (const [word, byClass] of tally) {
    const total = [...byClass.values()].reduce((a, b) => a + b, 0)
    const [cls, support] = [...byClass].sort((a, b) => b[1] - a[1])[0]
    if (support >= MIN_WORD_SUPPORT && support / total >= MIN_AGREEMENT) {
      learned.set(word, { class: cls, support })
    }
  }
  return learned
}

/** The class the person's own words point to for a title, or null when they say nothing or disagree. */
export function learnedClassFor(
  title: string,
  learned: LearnedWords,
): { class: EventClass; support: number; word: string } | null {
  const votes = new Map<EventClass, { support: number; word: string }>()
  for (const word of titleWords(title)) {
    const hit = learned.get(word)
    if (!hit) continue
    const prev = votes.get(hit.class)
    votes.set(hit.class, {
      support: (prev?.support ?? 0) + hit.support,
      word: prev && prev.support >= hit.support ? prev.word : word,
    })
  }
  const ranked = [...votes].sort((a, b) => b[1].support - a[1].support)
  if (ranked.length === 0) return null
  if (ranked.length > 1 && ranked[0][1].support === ranked[1][1].support) return null // the words disagree
  const [cls, { support, word }] = ranked[0]
  return { class: cls, support, word }
}
