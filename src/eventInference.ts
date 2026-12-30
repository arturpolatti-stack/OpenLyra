/**
 * Lyra — Event Nature Inference Layer
 * Sits between raw calendar data and the structural rules engine.
 * Classifies what each event actually IS, not just when it is.
 *
 * Does not modify the rules engine. Enriches event data before it enters.
 */

import type { CalendarEvent, EventClass, EventNature, InferenceConfidence } from './types'
import {
  INFERENCE_KEYWORDS as KW,
  LOCATION_KEYWORDS,
  LOOSE_SOCIAL_KEYWORDS,
  VIDEO_LINK_PATTERN,
} from './keywords'
import { findKeyword } from './textMatch'
import { loadCorrections, saveCorrection, correctionTitleKey } from './corrections'
import { loadLearnedWords, learnedClassFor, OVERRULE_SUPPORT, type LearnedWords } from './learnedWords'
import { durationMinutes as durationMin } from './time'
import { loadModelClasses } from './modelClassStore'
import { THRESHOLDS } from './thresholds'
import { lacksHighStakesContext } from './eventPredicates'

// ─── Types ────────────────────────────────────────────────────────────────────

export type { EventClass, EventNature, InferenceConfidence }

// ─── Helpers ──────────────────────────────────────────────────────────────────

function startHour(event: CalendarEvent): number {
  return parseInt(event.startTime.split(':')[0], 10)
}

function matchKw(title: string, cls: EventClass): string | null {
  return findKeyword(title.toLowerCase(), KW[cls])
}

function effectiveTitle(event: CalendarEvent): string {
  return event.normalizedTitle ?? event.title
}

// ─── Corrections (user feedback loop) ────────────────────────────────────────

export { saveCorrection }

// ─── Core classifier ──────────────────────────────────────────────────────────

interface ClassScore {
  score: number
  signals: string[]
}

const hasTitleEvidence = (s: ClassScore): boolean => s.signals.some(sig => sig.startsWith('title:'))
/** The calendar itself says what this is (Google's `focusTime`): as good as a title. */
const hasCalendarEvidence = (s: ClassScore): boolean => s.signals.some(sig => sig.startsWith('calendar:'))
const hasStrongEvidence = (s: ClassScore): boolean => hasTitleEvidence(s) || hasCalendarEvidence(s)
/** Something around the event, not its title: a place, a call link, a guest from outside. Medium at best. */
const hasContextEvidence = (s: ClassScore): boolean => s.signals.some(sig => sig.startsWith('context:'))

/** The signal that decided comes first, then the circumstances (a stable order). */
const evidenceFirst = (signals: string[]): string[] => [
  ...signals.filter(sig => /^(title|calendar|context):/.test(sig)),
  ...signals.filter(sig => !/^(title|calendar|context):/.test(sig)),
]

/** "Catch-up with Rui" at 3pm on a Tuesday is a meeting; on a Saturday, or at a café, it is not. */
function isWorkCatchUp(event: CalendarEvent, socialWord: string): boolean {
  const { highStakesDayStartHour: from, highStakesDayEndHour: to } = THRESHOLDS.inference
  const hour = startHour(event)
  const weekday = new Date(`${event.date}T00:00:00Z`).getUTCDay()
  return (
    LOOSE_SOCIAL_KEYWORDS.includes(socialWord) &&
    (event.attendees?.length ?? 0) >= 2 &&
    weekday >= 1 &&
    weekday <= 5 &&
    hour >= from &&
    hour <= to &&
    locationClass(event)?.cls !== 'social'
  )
}

/** The class a place names (an airport, a gym, a clinic), when its words say one. */
function locationClass(event: CalendarEvent): { cls: EventClass; word: string } | null {
  const loc = event.location
  if (typeof loc !== 'string' || loc.trim() === '') return null
  for (const [cls, words] of Object.entries(LOCATION_KEYWORDS) as Array<[EventClass, string[]]>) {
    const word = findKeyword(loc.toLowerCase(), words)
    if (word) return { cls, word: word.trim() }
  }
  return null
}

const hasVideoLink = (event: CalendarEvent): boolean =>
  VIDEO_LINK_PATTERN.test(`${event.location ?? ''} ${event.description ?? ''}`)

const hasExternalGuest = (event: CalendarEvent): boolean =>
  Array.isArray(event.attendeeDetails) && event.attendeeDetails.some(a => a.isExternal === true)

function scoreAllClasses(event: CalendarEvent): Record<EventClass, ClassScore> {
  const t = effectiveTitle(event).toLowerCase()
  const dur = durationMin(event)
  const hour = startHour(event)
  const attendees = event.attendees?.length ?? 0

  const s = (): ClassScore => ({ score: 0, signals: [] })
  const scores: Record<EventClass, ClassScore> = {
    'high-stakes': s(),
    'deep-work': s(),
    collaborative: s(),
    administrative: s(),
    social: s(),
    personal: s(),
    travel: s(),
    recovery: s(),
  }

  function add(cls: EventClass, pts: number, signal: string) {
    scores[cls].score += pts
    scores[cls].signals.push(signal)
  }

  // ── HIGH-STAKES ────────────────────────────────────────────────────────────
  const hsKw = matchKw(t, 'high-stakes')
  if (hsKw) add('high-stakes', 3, `title:${hsKw}`)
  if (dur >= 60 && dur <= 180) add('high-stakes', 1, `duration:${dur}min`)
  if (hour >= 9 && hour <= 17) add('high-stakes', 1, 'time:business-hours')
  if (attendees >= 1) add('high-stakes', 1, `attendees:${attendees}`)

  // ── DEEP-WORK ──────────────────────────────────────────────────────────────
  const dwKw = matchKw(t, 'deep-work')
  if (dwKw) add('deep-work', 3, `title:${dwKw}`)
  if (attendees === 0) add('deep-work', 2, 'attendees:solo')
  if (dur >= 90) add('deep-work', 2, `duration:${dur}min`)
  else if (dur >= 60) add('deep-work', 1, `duration:${dur}min`)
  if (hour >= 8 && hour <= 12) add('deep-work', 1, 'time:morning')

  // ── COLLABORATIVE ──────────────────────────────────────────────────────────
  const socialWord = matchKw(t, 'social')
  const looseCatchUp = socialWord !== null && isWorkCatchUp(event, socialWord)
  const colKw = matchKw(t, 'collaborative') ?? (looseCatchUp ? socialWord : null)
  if (colKw) add('collaborative', 2, `title:${colKw}`)
  if (attendees >= 2) add('collaborative', 3, `attendees:${attendees}`)
  else if (attendees === 1) add('collaborative', 1, `attendees:${attendees}`)
  if (dur >= 30 && dur <= 90) add('collaborative', 1, `duration:${dur}min`)

  // ── ADMINISTRATIVE ─────────────────────────────────────────────────────────
  const adKw = matchKw(t, 'administrative')
  if (adKw) add('administrative', 3, `title:${adKw}`)
  if (dur <= 30 && attendees === 0) add('administrative', 2, 'duration:short-solo')
  else if (dur <= 30) add('administrative', 1, 'duration:short')

  // ── SOCIAL ─────────────────────────────────────────────────────────────────
  const socKw = looseCatchUp ? null : socialWord
  if (socKw) add('social', 3, `title:${socKw}`)
  if (socKw && hour >= 12 && hour <= 14) add('social', 1, 'time:lunch')
  if (socKw && hour >= 18) add('social', 1, 'time:evening')

  // ── PERSONAL ───────────────────────────────────────────────────────────────
  const perKw = matchKw(t, 'personal')
  if (perKw) add('personal', 3, `title:${perKw}`)
  if (perKw && attendees === 0) add('personal', 1, 'attendees:solo')

  // ── TRAVEL ─────────────────────────────────────────────────────────────────
  const trvKw = matchKw(t, 'travel')
  if (trvKw) add('travel', 4, `title:${trvKw}`)

  // ── RECOVERY ───────────────────────────────────────────────────────────────
  const recKw = matchKw(t, 'recovery')
  if (recKw) add('recovery', 4, `title:${recKw}`)

  // ── CONTEXT: what the calendar and the surroundings say, when the title says nothing ──
  // The calendar's own type is an explicit statement; the rest are assumptions.
  if (event.eventType === 'focusTime') add('deep-work', 4, 'calendar:focus-time')
  if (event.eventType === 'outOfOffice' && !event.isAllDay) add('personal', 3, 'context:out-of-office')
  const place = locationClass(event)
  if (place) add(place.cls, 3, `context:location:${place.word}`)
  // Two people and nothing else is a coin toss; a call link or a guest from outside says it is a meeting.
  if (attendees >= 2 && (hasVideoLink(event) || hasExternalGuest(event))) {
    add('collaborative', 3, hasVideoLink(event) ? 'context:video-link' : 'context:external-guest')
  }

  return scores
}

/**
 * Main classification function.
 * Returns null when confidence is 'low' (caller should treat event as unclassified).
 */
export function classifyEvent(
  event: CalendarEvent,
  corrections: ReadonlyMap<string, EventClass> = loadCorrections(),
  learned: LearnedWords = loadLearnedWords(),
  modelClasses: ReadonlyMap<string, EventClass | null> = loadModelClasses(),
): EventNature | null {
  const builtIn = classifyBuiltIn(event, corrections)
  if (builtIn?.signals[0] === 'user:correction') return builtIn

  // Words the person taught fill gaps and settle guesses. They overrule clear
  // title evidence only when several corrected titles back them.
  const taught = learnedClassFor(event.title, learned)
  if (taught && (!builtIn || builtIn.assumption || taught.support >= OVERRULE_SUPPORT)) {
    return {
      class: taught.class,
      confidence: 'high',
      signals: [`user:learned:${taught.word}`],
      assumption: false,
    }
  }
  if (builtIn) return builtIn

  // Last resort, opt-in: what the model said about this title. A guess that only fills a blank.
  const guess = modelClasses.get(correctionTitleKey(event.title))
  if (guess) return { class: guess, confidence: 'medium', signals: ['model:classify'], assumption: true }
  return null
}

function classifyBuiltIn(
  event: CalendarEvent,
  corrections: ReadonlyMap<string, EventClass>,
): EventNature | null {
  // User corrections take absolute precedence
  const byId = corrections.get(event.id)
  const byTitle = corrections.get(correctionTitleKey(event.title))

  if (byId || byTitle) {
    return {
      class: (byId ?? byTitle) as EventClass,
      confidence: 'high',
      signals: ['user:correction'],
      assumption: false,
    }
  }

  const scores = scoreAllClasses(event)
  // A high-stakes title with nobody else and outside working hours ("Bring a board
  // game", 19:00, solo) is a word match with nothing behind it: the people and the
  // working day that make an event high-stakes are both missing. The class leaves
  // the running entirely; another class with title evidence, or no class at all,
  // takes over.
  if (scores['high-stakes'].score > 0 && lacksHighStakesContext(event)) {
    scores['high-stakes'] = { score: 0, signals: [] }
  }
  const entries = Object.entries(scores) as Array<[EventClass, ClassScore]>

  // What the title says outranks circumstance (duration, hour, attendees):
  // an 8-hour solo "Flight to NYC" is travel, not deep work. Circumstance
  // only decides when no class has any title evidence.
  // The calendar's own type counts as a title; context (a place, a call link) decides only when
  // neither says anything, and circumstance when nothing does.
  const strong = entries.filter(([, s]) => hasStrongEvidence(s))
  const contextual = entries.filter(([, s]) => hasContextEvidence(s))
  const pool = strong.length > 0 ? strong : contextual.length > 0 ? contextual : entries
  const ranked = pool.sort((a, b) => b[1].score - a[1].score)

  const [winClass, winScore] = ranked[0]

  if (winScore.score === 0) return null // low — don't classify, don't surface

  // Two people and no title evidence is not a meeting until proven otherwise:
  // staying unclassified is better than a confident-looking wrong guess.
  if (
    winClass === 'collaborative' &&
    !hasStrongEvidence(winScore) &&
    !hasContextEvidence(winScore) &&
    (event.attendees?.length ?? 0) <= THRESHOLDS.inference.ambiguousPairMaxAttendees
  ) {
    return null
  }

  // Without any title evidence only two guesses are defensible: a long solo
  // block is deep work, and a group of three or more is a meeting (the pair
  // case was handled above). Every other circumstance-only guess is noise.
  if (!hasStrongEvidence(winScore) && !hasContextEvidence(winScore)) {
    const longSoloBlock =
      winClass === 'deep-work' && durationMin(event) >= THRESHOLDS.inference.circumstantialDeepWorkMinMinutes
    if (!longSoloBlock && winClass !== 'collaborative') return null
  }

  // Two classes with title evidence and the same score ("Family dinner": family is personal,
  // dinner is social) are a coin toss, and the winner is only the one listed first. A coin
  // toss is not 'high': it is surfaced as an assumption.
  const tied = ranked.length > 1 && hasStrongEvidence(ranked[1][1]) && ranked[1][1].score === winScore.score

  // 'high' needs title evidence. Circumstance alone is a guess and is
  // surfaced as an assumption.
  const confidence: InferenceConfidence =
    winScore.score >= 3 && hasStrongEvidence(winScore) && !tied
      ? 'high'
      : winScore.score >= 1
        ? 'medium'
        : 'low'

  if (confidence === 'low') return null

  return {
    class: winClass,
    confidence,
    signals: evidenceFirst(winScore.signals).slice(0, 3),
    assumption: confidence === 'medium',
  }
}

// ─── Bulk enrichment (called by rules engine entry point) ─────────────────────

/**
 * Enriches a list of events with nature classifications.
 * Returns new event objects — originals are not mutated.
 */
export function enrichEvents(events: CalendarEvent[]): CalendarEvent[] {
  const corrections = loadCorrections() // read the store once, not once per event
  const learned = loadLearnedWords()
  const modelClasses = loadModelClasses()
  return events.map(event => {
    const nature = classifyEvent(event, corrections, learned, modelClasses)
    return nature ? { ...event, nature } : { ...event }
  })
}
