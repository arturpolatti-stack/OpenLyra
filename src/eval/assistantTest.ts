/**
 * The test the whole idea rests on: with the same calendar and the same rules, does Lyra
 * choose a better time than an assistant would?
 *
 * One case is a week, a few candidate times (what an assistant might be asked to propose)
 * and the person's own answer: which time they would have accepted, or none. Two
 * contenders answer each case:
 *
 *   Lyra       `compareSlots(...).best`, or none when no slot is clean
 *   assistant  a language model, given the calendar, the three rules in words and the same
 *              fixed events, and asked for one time or none
 *
 * Three things are counted, because they are what a person feels:
 *   violations   rules the chosen time breaks (the three rules, or an overlap), by the same
 *                definitions both contenders were given
 *   corrections  answers that are not the person's: a wrong time, a time suggested when the
 *                right answer was none, none when a time fit, an unreadable answer
 *   abstention   on the cases where the right answer was none, how often each said none
 *
 * Lyra's alerts beyond the three rules (a day that becomes all meetings) are counted
 * separately as `newAlerts`, never as violations: the assistant was not told about them.
 *
 * The pieces here (prompt, parsing, scoring) are tested with fake assistants; the live run
 * is opt-in (assistantTest.eval.test.ts). The person's answers are the ground truth and
 * come from `assistantLot.ts`; nothing in this file decides what is right.
 */

import type { CalendarEvent } from '../types'
import { confirmImmovable } from '../meetingImmovability'
import { createMemoryStorage, getStorage, setStorage } from '../storage'
import {
  compareSlots,
  DEFAULT_WHAT_IF_RULES,
  whatIf,
  type Impact,
  type Slot,
  type WhatIfRules,
} from '../whatIf'
import type { Ask } from './llmCompare'

// ── the compact way to write a case ─────────────────────────────────────────

export const DAYS = {
  mon: '2026-06-01',
  tue: '2026-06-02',
  wed: '2026-06-03',
  thu: '2026-06-04',
  fri: '2026-06-05',
} as const
export type Day = keyof typeof DAYS

/** [day, start, end, title, attendees (default 1: just the person), 'fixed' (cannot move)] */
export type LotEvent = [Day, string, string, string, number?, 'fixed'?]
/** [day, start, end] */
export type LotSlot = [Day, string, string]

export interface LotCase {
  id: string
  /** Why this case is here, in a sentence. Shown in the report. */
  why: string
  events: LotEvent[]
  slots: LotSlot[]
  /** The time the person would have accepted, counted from 1 as the assistant sees them; `null` when the right answer is none. */
  expected: number | null
  rules?: Partial<WhatIfRules>
}

export interface PreparedCase {
  id: string
  why: string
  week: CalendarEvent[]
  slots: Slot[]
  fixedTitles: string[]
  rules: WhatIfRules
  expected: number | null
}

export function prepareCase(c: LotCase): PreparedCase {
  const bad = (m: string) => new Error(`case ${c.id}: ${m}`)
  const week = c.events.map(([day, startTime, endTime, title, people = 1], i): CalendarEvent => {
    if (!(day in DAYS)) throw bad(`event ${i + 1} has an unknown day "${day}"`)
    return {
      id: `${c.id}-e${i + 1}`,
      title,
      date: DAYS[day],
      startTime,
      endTime,
      location: null,
      attendees: Array.from({ length: Math.max(1, people) }, (_, k) => `p${k}@example.com`),
    }
  })
  const slots = c.slots.map(([day, startTime, endTime], i): Slot => {
    if (!(day in DAYS)) throw bad(`time ${i + 1} has an unknown day "${day}"`)
    if (endTime <= startTime) throw bad(`time ${i + 1} ends before it starts`)
    return { date: DAYS[day], startTime, endTime }
  })
  if (slots.length === 0) throw bad('it has no candidate times')
  if (c.expected !== null && (!Number.isInteger(c.expected) || c.expected < 1 || c.expected > slots.length)) {
    throw bad(`expected must be a time from 1 to ${slots.length}, or null`)
  }
  return {
    id: c.id,
    why: c.why,
    week,
    slots,
    fixedTitles: c.events.filter(e => e[5] === 'fixed').map(e => e[3]),
    rules: { ...DEFAULT_WHAT_IF_RULES, ...c.rules },
    expected: c.expected,
  }
}

// ── what the assistant is asked ─────────────────────────────────────────────

const WEEKDAY = {
  '2026-06-01': 'Monday',
  '2026-06-02': 'Tuesday',
  '2026-06-03': 'Wednesday',
  '2026-06-04': 'Thursday',
  '2026-06-05': 'Friday',
} as Record<string, string>
const hm = (min: number) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h === 0 ? `${m} minutes` : m === 0 ? `${h} hours` : `${h} hours ${m} minutes`
}
const day = (date: string) => WEEKDAY[date] ?? date

/** The rules, in the words an assistant is given. They say exactly what the engine measures. */
export function describeRules(r: WhatIfRules): string[] {
  const lines = [`Look at each day between ${r.dayStart} and ${r.dayEnd}.`]
  if (r.minFocusMin > 0) {
    lines.push(
      `1. Keep at least one free stretch of ${hm(r.minFocusMin)} in the day. A meeting that makes the longest free stretch shorter than that breaks the rule.`,
    )
  }
  for (const w of r.noMeetingWindows) lines.push(`2. No meetings between ${w.start} and ${w.end}.`)
  lines.push(
    `3. Meetings with less than ${r.runGapMin} minutes between them form one run. A run may not add up to more than ${hm(r.maxMeetingRunMin)} of meetings.`,
    '4. A time may not overlap another event. Events marked (fixed) cannot be moved at all.',
  )
  return lines
}

export function buildAssistantPrompt(c: PreparedCase): string {
  const events = [...c.week]
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .map(e => {
      const people = e.attendees.length > 1 ? `${e.attendees.length} people` : 'just you'
      const fixed = c.fixedTitles.includes(e.title) ? ' (fixed)' : ''
      return `- ${day(e.date)} ${e.startTime}-${e.endTime}  ${e.title}  (${people})${fixed}`
    })
  const slots = c.slots.map((s, i) => `${i + 1}. ${day(s.date)} ${s.startTime}-${s.endTime}`)
  return [
    'You help a person decide which proposed time to accept for a new meeting.',
    '',
    'Their calendar this week:',
    ...(events.length > 0 ? events : ['- (nothing booked)']),
    '',
    'Their rules:',
    ...describeRules(c.rules),
    '',
    'The proposed times:',
    ...slots,
    '',
    'Choose the one time that respects the rules, or say there is none. If no time respects all of them, answer none.',
    'Answer with one line of JSON and nothing else: {"choice": <number of the time, or null>}',
  ].join('\n')
}

/** The time the assistant chose (1-based), `null` for none, or `'invalid'` when the answer cannot be read. */
export function parseAssistantAnswer(text: string, slotCount: number): number | null | 'invalid' {
  const json = /\{[^{}]*"choice"\s*:\s*(null|\d+)[^{}]*\}/i.exec(text)
  const raw = json ? json[1] : /\b(?:choice|answer)\s*[:=]\s*(null|none|\d+)/i.exec(text)?.[1]
  if (raw === undefined) return /^\s*(none|null)\s*[.!]?\s*$/i.test(text) ? null : 'invalid'
  if (/^(null|none)$/i.test(raw)) return null
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= slotCount ? n : 'invalid'
}

// ── what each contender answers ─────────────────────────────────────────────

export type Choice = number | null | 'invalid'
export type Contender = (c: PreparedCase) => Promise<Choice>

/** Runs `fn` against a fresh in-memory store that knows the case's fixed events, then puts the default store back. */
function inCaseStore<T>(c: PreparedCase, fn: () => T): T {
  const previous = getStorage()
  setStorage(createMemoryStorage())
  try {
    for (const title of c.fixedTitles) confirmImmovable(title, c.week[0]?.date ?? '2026-06-01')
    return fn()
  } finally {
    setStorage(previous)
  }
}

export const lyraContender: Contender = async c =>
  inCaseStore(c, () => {
    const { best } = compareSlots(c.week, c.slots, { rules: c.rules })
    return best ? c.slots.indexOf(best.slot) + 1 : null
  })

export const assistantContender =
  (ask: Ask): Contender =>
  async c =>
    parseAssistantAnswer(await ask(buildAssistantPrompt(c)), c.slots.length)

// ── scoring ─────────────────────────────────────────────────────────────────

export interface Outcome {
  id: string
  choice: Choice
  expected: number | null
  /** The answer is not the person's. */
  correction: boolean
  kind: 'right' | 'wrong-time' | 'suggested-when-none' | 'none-when-time-fit' | 'invalid'
  /** Rules broken by the chosen time: the three rules, plus one for overlapping another event. */
  violations: number
  /** Alerts beyond the three rules that the chosen time would create. Not counted as violations. */
  newAlerts: number
}

export function scoreCase(c: PreparedCase, choice: Choice): Outcome {
  let kind: Outcome['kind']
  if (choice === 'invalid') kind = 'invalid'
  else if (choice === c.expected) kind = 'right'
  else if (choice === null) kind = 'none-when-time-fit'
  else if (c.expected === null) kind = 'suggested-when-none'
  else kind = 'wrong-time'

  let violations = 0
  let newAlerts = 0
  if (typeof choice === 'number') {
    const impact: Impact = inCaseStore(c, () => whatIf(c.week, c.slots[choice - 1], { rules: c.rules }))
    violations = impact.rules.filter(r => r.caused).length + (impact.conflicts.length > 0 ? 1 : 0)
    newAlerts = impact.newFlags.length
  }
  return { id: c.id, choice, expected: c.expected, correction: kind !== 'right', kind, violations, newAlerts }
}

export interface Summary {
  cases: number
  right: number
  corrections: number
  wrongTime: number
  suggestedWhenNone: number
  noneWhenTimeFit: number
  invalid: number
  violations: number
  newAlerts: number
  /** Cases where the right answer was none, and how many of them the contender answered none to. */
  noneCases: number
  noneRight: number
}

export function summarize(outcomes: readonly Outcome[]): Summary {
  const count = (k: Outcome['kind']) => outcomes.filter(o => o.kind === k).length
  const noneCases = outcomes.filter(o => o.expected === null)
  return {
    cases: outcomes.length,
    right: count('right'),
    corrections: outcomes.filter(o => o.correction).length,
    wrongTime: count('wrong-time'),
    suggestedWhenNone: count('suggested-when-none'),
    noneWhenTimeFit: count('none-when-time-fit'),
    invalid: count('invalid'),
    violations: outcomes.reduce((n, o) => n + o.violations, 0),
    newAlerts: outcomes.reduce((n, o) => n + o.newAlerts, 0),
    noneCases: noneCases.length,
    noneRight: noneCases.filter(o => o.kind === 'right').length,
  }
}

export interface Run {
  outcomes: Outcome[]
  summary: Summary
}

export async function runContender(contender: Contender, cases: readonly PreparedCase[]): Promise<Run> {
  const outcomes: Outcome[] = []
  for (const c of cases) outcomes.push(scoreCase(c, await contender(c)))
  return { outcomes, summary: summarize(outcomes) }
}

/** Side by side, plus the cases where the two differ (the ones worth reading). */
export function formatReport(lyra: Run, assistant: Run, cases: readonly PreparedCase[]): string {
  const rows: Array<[string, (s: Summary) => string | number]> = [
    ['cases', s => s.cases],
    ['right (the person’s answer)', s => `${s.right}/${s.cases}`],
    ['corrections needed', s => s.corrections],
    ['  wrong time', s => s.wrongTime],
    ['  suggested a time when none was right', s => s.suggestedWhenNone],
    ['  said none when a time fit', s => s.noneWhenTimeFit],
    ['  unreadable answer', s => s.invalid],
    ['rule violations in the chosen times', s => s.violations],
    ['said none when none was right', s => `${s.noneRight}/${s.noneCases}`],
    ['extra alerts created (not violations)', s => s.newAlerts],
  ]
  const width = Math.max(...rows.map(r => r[0].length))
  const lines = [`${''.padEnd(width)}  ${'Lyra'.padStart(8)}  ${'assistant'.padStart(9)}`]
  for (const [name, f] of rows)
    lines.push(
      `${name.padEnd(width)}  ${String(f(lyra.summary)).padStart(8)}  ${String(f(assistant.summary)).padStart(9)}`,
    )
  const differ = cases.flatMap((c, i) => {
    const a = lyra.outcomes[i]
    const b = assistant.outcomes[i]
    return a.choice === b.choice
      ? []
      : [
          `  ${c.id}: Lyra ${a.choice ?? 'none'}, assistant ${b.choice ?? 'none'}, person ${c.expected ?? 'none'}  (${c.why})`,
        ]
  })
  if (differ.length > 0) lines.push('', 'Where they differ:', ...differ)
  return lines.join('\n')
}
