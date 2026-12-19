/**
 * Opt-in: ask a model what kind of event a title is, when the built-in classifier has no answer.
 *
 * Off unless the person agreed that an AI model reads titles (`useModelNormalization`) AND
 * `classifyWithModel` is on. What leaves the device, per distinct unclassified title: the title,
 * the number of people invited, the length in minutes, the start hour, and whether there is a
 * video link (yes/no), plus, unless the host turns it off, up to eight of the person's own corrected
 * titles with the class they gave (so the model learns their vocabulary). No emails, no location, no description, no link. Answers are cached on
 * the device (`modelClassStore.ts`) and only ever fill a blank; they never overrule a title,
 * a learned word or a correction, and are never saved as a correction.
 */

import { classifyEvent } from './eventInference'
import { loadCorrections, correctionTitleKey } from './corrections'
import { correctedExamples, loadLearnedWords, titleWords } from './learnedWords'
import { answeredModelTitles, modelClassificationOn, saveModelClasses } from './modelClassStore'
import { buildHeaders, fetchWithTimeout } from './network'
import { durationMinutes } from './time'
import { VIDEO_LINK_PATTERN } from './keywords'
import { EVENT_CLASSES, type CalendarEvent, type EventClass, type WeekPreScan } from './types'

/** Most titles sent for one week. */
export const MAX_MODEL_TITLES_PER_WEEK = 20
const MAX_TITLE_LENGTH = 200

/** What is sent about one title. Nothing else leaves the device. */
export interface ModelClassItem {
  title: string
  attendeeCount: number
  durationMin: number
  hour: number
  hasLink: boolean
}

/** Most of the person's own past labels sent along as examples. */
export const MAX_MODEL_EXAMPLES = 8

/** One of the person's own corrections: a title they labelled and the class they gave it. */
export interface ModelExample {
  title: string
  class: EventClass
}

export interface ModelClassifyOptions {
  /**
   * Send up to `MAX_MODEL_EXAMPLES` of the person's own corrected titles (title and class only) so the
   * model learns their vocabulary ("padel" is social for them). Default true; `false` sends none.
   */
  examples?: boolean
  backendUrl?: string
  authToken?: string
  /** Overrides the stored `useModelNormalization` consent for this call. */
  useModelNormalization?: boolean
}

/** The classification endpoint for a backend URL; undefined when there is no URL (the default applies). */
export function classifyEndpointFromBackendUrl(backendUrl?: string): string | undefined {
  if (!backendUrl) return undefined
  const trimmed = backendUrl.replace(/\/+$/, '')
  return trimmed.endsWith('/api/classify') ? trimmed : `${trimmed}/api/classify`
}

/** Accepts `{ classes: (EventClass | null)[] }` only if exactly shaped as expected. */
export function parseModelClasses(data: unknown, expectedLength: number): (EventClass | null)[] | null {
  if (typeof data !== 'object' || data === null) return null
  const classes = (data as { classes?: unknown }).classes
  if (!Array.isArray(classes) || classes.length !== expectedLength) return null
  const ok = classes.every(
    c => c === null || (typeof c === 'string' && (EVENT_CLASSES as readonly string[]).includes(c)),
  )
  return ok ? (classes as (EventClass | null)[]) : null
}

/** What is sent about one event; the evaluation runner builds the same shape. */
export const toModelClassItem = (event: CalendarEvent): ModelClassItem => ({
  title: event.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH),
  attendeeCount: event.attendees.length,
  durationMin: Math.round(durationMinutes(event)),
  hour: Number.parseInt(event.startTime.slice(0, 2), 10) || 0,
  hasLink: VIDEO_LINK_PATTERN.test(`${event.location ?? ''} ${event.description ?? ''}`),
})

/**
 * The person's corrections that best explain the titles being asked about: the ones sharing a word
 * with them first, then the newest. Titles in the batch itself are left out.
 */
export function pickExamples(
  items: readonly ModelClassItem[],
  corrected: readonly ModelExample[] = correctedExamples(),
  max = MAX_MODEL_EXAMPLES,
): ModelExample[] {
  const asked = new Set(items.map(i => correctionTitleKey(i.title)))
  const words = new Set(items.flatMap(i => titleWords(i.title)))
  return corrected
    .map((e, order) => ({ e, order, shared: titleWords(e.title).filter(w => words.has(w)).length }))
    .filter(({ e }) => !asked.has(e.title))
    .sort((a, b) => b.shared - a.shared || b.order - a.order)
    .slice(0, max)
    .map(({ e }) => ({ title: e.title.slice(0, MAX_TITLE_LENGTH), class: e.class }))
}

/** The week's events carrying the title as the pre-scan read it, the way the classifier sees them. */
export const withReadTitles = (events: CalendarEvent[], preScan: WeekPreScan): CalendarEvent[] => {
  const read = new Map(preScan.events.map(e => [e.eventId, e.normalizedTitle]))
  return events.map(e => ({ ...e, normalizedTitle: read.get(e.id) ?? e.title }))
}

/** The items to send: one per distinct title nothing on the device classifies and the model was not asked about. */
export function modelClassItems(events: CalendarEvent[]): ModelClassItem[] {
  const corrections = loadCorrections()
  const learned = loadLearnedWords()
  const asked = answeredModelTitles()
  const seen = new Set<string>()
  const items: ModelClassItem[] = []
  for (const event of events) {
    if (event.isAllDay || !event.title.trim()) continue
    const key = correctionTitleKey(event.title)
    if (seen.has(key) || asked.has(key)) continue
    seen.add(key)
    if (classifyEvent(event, corrections, learned, new Map())) continue
    items.push(toModelClassItem(event))
    if (items.length >= MAX_MODEL_TITLES_PER_WEEK) break
  }
  return items
}

/**
 * Asks the model about the week's unclassified titles and caches the answers. Resolves to how
 * many answers were stored. A no-op (0, nothing sent) while the consent or the switch is off;
 * a failed or malformed response stores nothing and never throws.
 */
export async function askModelClasses(
  events: CalendarEvent[],
  options: ModelClassifyOptions = {},
): Promise<number> {
  if (!modelClassificationOn(options.useModelNormalization)) return 0
  const items = modelClassItems(events)
  if (items.length === 0) return 0
  const examples = options.examples === false ? [] : pickExamples(items)
  const endpoint = classifyEndpointFromBackendUrl(options.backendUrl) ?? '/api/classify'
  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: buildHeaders(endpoint, options.authToken),
      body: JSON.stringify(examples.length > 0 ? { items, examples } : { items }),
    })
    if (!res.ok) return 0
    const classes = parseModelClasses(await res.json(), items.length)
    if (!classes) return 0
    saveModelClasses(new Map(items.map((item, i) => [item.title, classes[i]] as const)))
    return classes.length
  } catch {
    return 0
  }
}
