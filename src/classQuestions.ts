/**
 * When Lyra cannot tell what an event is, it asks, instead of guessing or staying silent forever.
 *
 * The classifier is built to stay quiet when a title gives it nothing to go on (see
 * `classifyEvent`, which returns null). On titles it was not tuned for that is most of them,
 * and no keyword list can change it. What can: ask the person, and remember the answer. The
 * answer is a correction (`saveCorrection`), so the engine already knows what to do with it:
 * the title is classified from then on, and words that two or more corrected titles share are
 * learned (`learnedWords`) and carry to other titles.
 *
 *  - Lyra proposes the question; only the person answers. Nothing is classified by this module.
 *  - Few questions: the same title is asked once however many times it appears in the week, a
 *    title the person skipped is not asked again, and at most `max` (3 by default) come back.
 *  - The most useful first: the title an answer settles the most events for. That counts the
 *    title's own events, those of the other titles that share a word with it (two answers on a
 *    word teach it to every later title), and a title that shares a word with one already
 *    answered (one more answer makes the word count). Then the ones that repeat, then the longest.
 *  - It never asks about all-day events, free or "busy" blocks, declined events or empty titles.
 *  - The options are the engine's own classes. "None of these" is `skipClassQuestion`.
 *
 * Questions hold the event title: they are for the person on their own device. They are not
 * built for an outside assistant and `toShareable` never carries them.
 *
 * Reads and writes the local store only. Nothing is uploaded, except through `classQuestionsAsync`
 * when the person has opted in to model normalization: then the titles go where `analyzeWeekAsync`
 * already sends them, and nowhere else.
 */

import type { CalendarEvent, EventClass } from './types'
import { EVENT_CLASSES } from './types'
import type { Copy } from './copy'
import { EN_COPY } from './copy'
import { EN_CLASS_QUESTIONS_COPY } from './copy/classQuestions'
import {
  normalizeEndpointFromBackendUrl,
  preScanWeek,
  preScanWeekAsync,
  type WeekPreScan,
} from './calendarPreScan'
import { getConfig } from './lyraConfig'
import { classifyEvent } from './eventInference'
import { askModelClasses, withReadTitles } from './modelClassify'
import { correctionTitleKey, loadCorrections, saveCorrection } from './corrections'
import { isFreeBlock } from './eventPredicates'
import { loadLearnedWords, loadSingleSupportWords, titleWords } from './learnedWords'
import { sanitizeEvents } from './sanitizeEvents'
import { getStorage } from './storage'
import { durationMinutes } from './time'

const SKIPPED_KEY = 'lyra_class_question_skipped'
const MAX_SKIPPED = 200
export const DEFAULT_MAX_QUESTIONS = 3

export interface ClassQuestion {
  /** The title, as the person wrote it. */
  title: string
  /** Ids of the events with this title in the week. The answer is stored against the first and the title. */
  eventIds: string[]
  /** How many times the title appears in the week. */
  count: number
  /** The first one: when it is, so the question can say "Tuesday 14:00". */
  date: string
  startTime: string
  endTime: string
  /** What the person can answer: the engine's classes. */
  options: readonly EventClass[]
  /**
   * Other titles of the week that Lyra also cannot tell and that share a word with this one
   * (at most three, as written): an answer here, and one there, teach the word to both.
   */
  related?: string[]
}

export interface ClassQuestionOptions {
  /** At most this many questions (default 3). */
  max?: number
}

function loadSkipped(): string[] {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(SKIPPED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** The events Lyra stays silent about in this week, worth a question, most useful first. */
export function classQuestions(week: CalendarEvent[], options: ClassQuestionOptions = {}): ClassQuestion[] {
  const max = questionLimit(options)
  if (max === 0) return []
  const clean = sanitizeEvents(week)
  return buildQuestions(clean, preScanWeek(clean), max)
}

export interface ClassQuestionsAsyncOptions extends ClassQuestionOptions {
  backendUrl?: string
  authToken?: string
  /** Same opt-in as `analyzeWeekAsync`: off by default, and then nothing leaves the device. */
  useModelNormalization?: boolean
}

/**
 * Same questions, for a host that reads titles through the backend's model translation
 * (`analyzeWeekAsync`). A title the model translates into something Lyra can classify is not
 * asked about. Without the opt-in (`useModelNormalization`, off by default) it is exactly
 * `classQuestions` and nothing leaves the device; with it, the titles go to the same
 * `/api/normalize` endpoint as the analysis, and a failed call falls back to the local reading.
 */
export async function classQuestionsAsync(
  week: CalendarEvent[],
  options: ClassQuestionsAsyncOptions = {},
): Promise<ClassQuestion[]> {
  const max = questionLimit(options)
  if (max === 0) return []
  const clean = sanitizeEvents(week)
  const useModel = options.useModelNormalization ?? getConfig().useModelNormalization
  const preScan = useModel
    ? await preScanWeekAsync(clean, normalizeEndpointFromBackendUrl(options.backendUrl), options.authToken)
    : preScanWeek(clean)
  if (useModel)
    await askModelClasses(withReadTitles(clean, preScan), { ...options, useModelNormalization: true })
  return buildQuestions(clean, preScan, max)
}

const questionLimit = (options: ClassQuestionOptions): number =>
  Math.max(0, Math.floor(options.max ?? DEFAULT_MAX_QUESTIONS))

function buildQuestions(clean: CalendarEvent[], preScan: WeekPreScan, max: number): ClassQuestion[] {
  const titles = new Map(preScan.events.map(e => [e.eventId, e.normalizedTitle]))
  const corrections = loadCorrections() // read the store once, not once per event
  const learned = loadLearnedWords()
  const skipped = new Set(loadSkipped())

  const byTitle = new Map<string, { events: CalendarEvent[]; minutes: number }>()
  for (const e of clean) {
    if (e.isAllDay || e.selfResponseStatus === 'declined' || isFreeBlock(e)) continue
    const key = correctionTitleKey(e.title)
    if (key === '' || skipped.has(key)) continue
    if (classifyEvent({ ...e, normalizedTitle: titles.get(e.id) ?? e.title }, corrections, learned)) continue
    const entry = byTitle.get(key) ?? { events: [], minutes: 0 }
    entry.events.push(e)
    entry.minutes = Math.max(entry.minutes, durationMinutes(e))
    byTitle.set(key, entry)
  }

  // Which unanswered titles share a word, and which share one with an answer already given.
  const wordKeys = new Map<string, string[]>()
  const wordsOf = new Map<string, string[]>()
  for (const [key, { events }] of byTitle) {
    const words = titleWords(events[0].title)
    wordsOf.set(key, words)
    for (const w of words) wordKeys.set(w, [...(wordKeys.get(w) ?? []), key])
  }
  const oneAnswerAway = loadSingleSupportWords()
  const reach = new Map<string, { score: number; related: string[] }>()
  for (const [key, { events }] of byTitle) {
    const relatedKeys = new Set<string>()
    for (const w of wordsOf.get(key) ?? [])
      for (const k of wordKeys.get(w) ?? []) if (k !== key) relatedKeys.add(k)
    let score = events.length
    for (const k of relatedKeys) score += byTitle.get(k)!.events.length
    if ((wordsOf.get(key) ?? []).some(w => oneAnswerAway.has(w))) score += events.length
    reach.set(key, {
      score,
      related: [...relatedKeys].slice(0, 3).map(k => byTitle.get(k)!.events[0].title.trim()),
    })
  }

  return [...byTitle.entries()]
    .sort(
      ([ka, a], [kb, b]) =>
        reach.get(kb)!.score - reach.get(ka)!.score ||
        b.events.length - a.events.length ||
        b.minutes - a.minutes ||
        `${a.events[0].date}${a.events[0].startTime}`.localeCompare(
          `${b.events[0].date}${b.events[0].startTime}`,
        ) ||
        ka.localeCompare(kb),
    )
    .slice(0, max)
    .map(([key, { events }]) => {
      const first = [...events].sort((a, b) =>
        `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`),
      )[0]
      return {
        title: first.title.trim(),
        eventIds: events.map(e => e.id),
        count: events.length,
        date: first.date,
        startTime: first.startTime,
        endTime: first.endTime,
        options: EVENT_CLASSES,
        related: reach.get(key)!.related,
      }
    })
}

/** The person's answer: this is a `cls`. Stored as a correction, so it also teaches the words in the title. */
export function answerClassQuestion(question: ClassQuestion, cls: EventClass): void {
  if (!(EVENT_CLASSES as readonly string[]).includes(cls)) return
  saveCorrection(question.eventIds[0] ?? '', question.title, cls)
}

/** "None of these" or "do not ask": Lyra does not ask about this title again. */
export function skipClassQuestion(question: ClassQuestion): void {
  const key = correctionTitleKey(question.title)
  if (key === '') return
  try {
    const skipped = loadSkipped().filter(k => k !== key)
    skipped.push(key)
    getStorage().setItem(SKIPPED_KEY, JSON.stringify(skipped.slice(-MAX_SKIPPED)))
  } catch {
    /* storage unavailable: it may be asked again */
  }
}

/** Lyra may ask about the skipped titles again. Does not touch answers. */
export function resetSkippedClassQuestions(): void {
  try {
    getStorage().removeItem(SKIPPED_KEY)
  } catch {
    /* silent */
  }
}

export interface ClassQuestionText {
  /** "What kind of event is “Zorbing”?" */
  prompt: string
  /** When and how often, for context: "Tuesday 14:00–15:00, 3 times this week". */
  context: string
  options: Array<{ class: EventClass; label: string }>
  skipLabel: string
  /** "Also helps with “Zorbing notes”." when other titles share a word; empty otherwise. */
  hint?: string
}

/** The question in words. The wording is `Copy.classQuestions`; a catalog without it gets English. */
export function describeClassQuestion(question: ClassQuestion, copy: Copy = EN_COPY): ClassQuestionText {
  const c = copy.classQuestions ?? EN_CLASS_QUESTIONS_COPY
  return {
    prompt: c.prompt(question.title),
    context: c.context(copy.dayLabel(question.date), question.startTime, question.endTime, question.count),
    options: question.options.map(cls => ({ class: cls, label: copy.eventClassLabels[cls] })),
    skipLabel: c.skip,
    hint:
      question.related && question.related.length > 0
        ? (c.related ?? EN_CLASS_QUESTIONS_COPY.related!)(question.related)
        : '',
  }
}
