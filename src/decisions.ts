/**
 * The person's decisions about proposed times, kept on the device where they can
 * read and correct them.
 *
 * When Lyra says what a slot would cost (see `whatIf`), the person answers:
 * accept it, decline it, or accept it anyway as an **exception**. Each answer is
 * an entry here. Entries hold the time asked about, what Lyra said, which of the
 * person's rules it would have broken, and the choice. They hold no event titles,
 * no attendees and nothing an outside assistant sent.
 *
 *  - An exception is for that slot only: the same date and times. It never
 *    authorises anything. Nothing in this module books or moves an event; it
 *    only remembers that the person said "yes, this once".
 *  - Any entry can be corrected ("I did not mean to accept that") or forgotten.
 *    A correction keeps what it was changed from, so the history stays honest.
 *  - Exceptions are a signal about the rules, not a way around them. When the
 *    person has made three exceptions to the same rule in 90 days, `rulesToRevisit`
 *    names it so the host can ask "does this rule still hold?". Lyra never
 *    relaxes a rule by itself.
 *
 * Everything stays in the local store. Nothing is uploaded.
 */

import { getStorage } from './storage'
import type { Impact, RuleName } from './whatIf'

const DECISIONS_KEY = 'lyra_decisions'
const DISMISSED_KEY = 'lyra_decision_dismissed'
const MAX_ENTRIES = 200
const DAY_MS = 86_400_000

export const REVISIT_WINDOW_DAYS = 90
/** Exceptions to one rule, within the window, before Lyra asks whether the rule still holds. */
export const EXCEPTIONS_BEFORE_ASKING = 3

export type DecisionChoice = 'accepted' | 'declined' | 'exception'
type Said = Impact['verdict']

export interface Decision {
  id: string
  ts: number
  slot: { date: string; startTime: string; endTime: string }
  /** What Lyra said about the slot. */
  said: Said
  /** The rules the slot would have broken. */
  broke: RuleName[]
  /** The numbers behind it, so a rule can be re-proposed from what the person accepted: minutes left in the longest free stretch, minutes of the meeting run. */
  measured?: { focus?: number; run?: number }
  /** The no-meeting windows the slot landed in. */
  windows?: string[]
  alerts: number
  overlaps: number
  choice: DecisionChoice
  /** Every change of mind, oldest first. `choice` is the latest. */
  corrections: Array<{ ts: number; from: DecisionChoice; to: DecisionChoice }>
}

const CHOICES: readonly DecisionChoice[] = ['accepted', 'declined', 'exception']
const SAID: readonly Said[] = ['clean', 'costly', 'blocked']
const RULES: readonly RuleName[] = ['focus', 'window', 'run']
const isChoice = (v: unknown): v is DecisionChoice => CHOICES.includes(v as DecisionChoice)
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/

function isDecision(v: unknown): v is Decision {
  if (typeof v !== 'object' || v === null) return false
  const d = v as Decision
  return (
    typeof d.id === 'string' &&
    typeof d.ts === 'number' &&
    typeof d.slot === 'object' &&
    d.slot !== null &&
    DATE_RE.test(d.slot.date) &&
    TIME_RE.test(d.slot.startTime) &&
    TIME_RE.test(d.slot.endTime) &&
    SAID.includes(d.said) &&
    Array.isArray(d.broke) &&
    d.broke.every(r => RULES.includes(r)) &&
    typeof d.alerts === 'number' &&
    typeof d.overlaps === 'number' &&
    isChoice(d.choice) &&
    Array.isArray(d.corrections)
  )
}

/** Stored JSON is untrusted: keep only well-formed entries. */
function load(): Decision[] {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(DECISIONS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isDecision) : []
  } catch {
    return []
  }
}

function save(entries: Decision[]): boolean {
  try {
    getStorage().setItem(DECISIONS_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)))
    return true
  } catch {
    return false
  }
}

const nextId = (entries: Decision[], now: number): string => {
  let n = 0
  while (entries.some(e => e.id === `d${now.toString(36)}-${n}`)) n++
  return `d${now.toString(36)}-${n}`
}

function measuresOf(impact: Impact): Pick<Decision, 'measured' | 'windows'> {
  const caused = (name: RuleName) => impact.rules.find(r => r.rule === name && r.caused)
  const measured: NonNullable<Decision['measured']> = {}
  const focus = caused('focus')
  const run = caused('run')
  const window = caused('window')
  if (focus) measured.focus = focus.after
  if (run) measured.run = run.after
  return {
    ...(Object.keys(measured).length > 0 ? { measured } : {}),
    ...(window?.detail?.length ? { windows: [...window.detail] } : {}),
  }
}

/** An exception only makes sense for a slot Lyra said something about. */
const allowsException = (said: Said): boolean => said !== 'clean'

/**
 * Remembers what the person decided about a slot.
 * Throws a RangeError for an exception to a slot that was clean: there was nothing to make an exception to.
 */
export function recordDecision(impact: Impact, choice: DecisionChoice, now: number = Date.now()): Decision {
  if (!isChoice(choice)) throw new RangeError('recordDecision: unknown choice')
  if (choice === 'exception' && !allowsException(impact.verdict)) {
    throw new RangeError('recordDecision: a clean slot has nothing to make an exception to')
  }
  const entries = load()
  const decision: Decision = {
    id: nextId(entries, now),
    ts: now,
    slot: { date: impact.slot.date, startTime: impact.slot.startTime, endTime: impact.slot.endTime },
    said: impact.verdict,
    broke: impact.rules.filter(r => r.caused).map(r => r.rule),
    ...measuresOf(impact),
    alerts: impact.newFlags.length,
    overlaps: impact.conflicts.length,
    choice,
    corrections: [],
  }
  save([...entries, decision])
  return decision
}

/** Everything remembered, newest first. */
export function getDecisions(): Decision[] {
  return load().reverse()
}

/**
 * The person changed their mind. The entry keeps what it was changed from.
 * Returns the updated entry, or null when there is no such entry or the change
 * is not possible (an exception to a slot that was clean).
 */
export function correctDecision(
  id: string,
  choice: DecisionChoice,
  now: number = Date.now(),
): Decision | null {
  if (!isChoice(choice)) return null
  const entries = load()
  const found = entries.find(e => e.id === id)
  if (!found || found.choice === choice) return found ?? null
  if (choice === 'exception' && !allowsException(found.said)) return null
  found.corrections.push({ ts: now, from: found.choice, to: choice })
  found.choice = choice
  save(entries)
  return found
}

/** Removes one entry entirely. */
export function forgetDecision(id: string): boolean {
  const entries = load()
  const kept = entries.filter(e => e.id !== id)
  if (kept.length === entries.length) return false
  return save(kept)
}

/** Forgets every decision and every dismissed question. */
export function resetDecisions(): void {
  try {
    getStorage().removeItem(DECISIONS_KEY)
    getStorage().removeItem(DISMISSED_KEY)
  } catch {
    /* storage unavailable: nothing to forget */
  }
}

/**
 * The exception the person made for exactly this slot (same date and times), if they did and still stand by it.
 * Pass `today` (YYYY-MM-DD, the person's local date) to let an exception end with its day: for a slot on an
 * earlier date it returns null. The engine never reads the clock itself.
 */
export function exceptionFor(
  slot: { date: string; startTime: string; endTime: string },
  today?: string,
): Decision | null {
  if (today && slot.date < today) return null
  const matches = load().filter(
    d =>
      d.choice === 'exception' &&
      d.slot.date === slot.date &&
      d.slot.startTime === slot.startTime &&
      d.slot.endTime === slot.endTime,
  )
  return matches.at(-1) ?? null
}

function loadDismissed(): Partial<Record<RuleName, number>> {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(DISMISSED_KEY) ?? '{}')
    if (typeof parsed !== 'object' || parsed === null) return {}
    const out: Partial<Record<RuleName, number>> = {}
    for (const rule of RULES) {
      const ts = (parsed as Record<string, unknown>)[rule]
      if (typeof ts === 'number') out[rule] = ts
    }
    return out
  } catch {
    return {}
  }
}

/**
 * Rules the person keeps making exceptions to: three or more exceptions within 90 days, counted
 * after the last time they answered the question for that rule. The host asks "does this rule
 * still hold?"; this module changes no rule.
 */
export function rulesToRevisit(now: number = Date.now()): Array<{ rule: RuleName; count: number }> {
  return RULES.map(rule => ({ rule, count: countedExceptions(rule, now).length })).filter(
    r => r.count >= EXCEPTIONS_BEFORE_ASKING,
  )
}

/**
 * The exceptions that count towards asking about a rule: still exceptions (not corrected away), within the
 * window, and made after the last time the person answered the question for that rule. Oldest first.
 */
export function countedExceptions(rule: RuleName, now: number = Date.now()): Decision[] {
  const since = now - REVISIT_WINDOW_DAYS * DAY_MS
  const answeredAt = loadDismissed()[rule] ?? -Infinity
  return load().filter(
    d => d.choice === 'exception' && d.ts >= since && d.ts > answeredAt && d.broke.includes(rule),
  )
}

/** The person answered the question for this rule (kept it or changed it): do not ask again for the exceptions made so far. */
export function dismissRevisit(rule: RuleName, now: number = Date.now()): void {
  if (!RULES.includes(rule)) return
  try {
    getStorage().setItem(DISMISSED_KEY, JSON.stringify({ ...loadDismissed(), [rule]: now }))
  } catch {
    /* storage unavailable: the question may be asked again */
  }
}
