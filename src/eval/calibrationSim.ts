/**
 * Simulation of per-person calibration (`calibration.ts`).
 *
 * QUIET_AFTER and the 90-day window were picked by reasoning, not measured.
 * This file measures what they do for *invented* people. The result is an
 * estimate about the rule, not evidence about real users: every number rests
 * on the assumptions in `Person`, which nobody has checked against real
 * behaviour. See "Calibration simulation" in README.md.
 */

import { CALIBRATION_WINDOW_DAYS } from '../calibration'

const DAY_MS = 86_400_000
const WEEK_DAYS = 7

/** A person who sees the same kind of insight once a week. */
export interface Person {
  /** Chance they answer "was this useful?" when asked. */
  answerRate: number
  /** Chance an answer is "not useful" (0 = always useful to them, 1 = always noise). */
  notUsefulRate: number
}

export interface Policy {
  quietAfter: number
  windowDays: number
  /**
   * Alternative being measured, not in the engine: besides leading by `quietAfter`,
   * "not useful" must be at least this share of the answers in the window.
   */
  minShare?: number
}

/** Small seeded generator so a run is reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The same rule as `getQuietedRules`, for one rule, with the policy as parameters. */
export function isQuieted(
  answers: { ts: number; notUseful: boolean }[],
  now: number,
  policy: Policy,
): boolean {
  const since = now - policy.windowDays * DAY_MS
  let notUseful = 0
  let useful = 0
  for (const a of answers) {
    if (a.ts < since) continue
    if (a.notUseful) notUseful++
    else useful++
  }
  if (notUseful - useful < policy.quietAfter) return false
  return policy.minShare === undefined || notUseful / (notUseful + useful) >= policy.minShare
}

/**
 * Weeks until the insight goes quiet for this person, or null if it never does
 * within `weeks`. Once quiet, the insight is not shown, so no more answers come.
 */
export function weeksUntilQuiet(
  person: Person,
  policy: Policy,
  weeks: number,
  rand: () => number,
): number | null {
  const answers: { ts: number; notUseful: boolean }[] = []
  for (let w = 0; w < weeks; w++) {
    const now = w * WEEK_DAYS * DAY_MS
    if (rand() < person.answerRate) answers.push({ ts: now, notUseful: rand() < person.notUsefulRate })
    if (isQuieted(answers, now, policy)) return w + 1
  }
  return null
}

export interface Cell {
  person: Person
  policy: Policy
  /** Share of simulated people for whom the insight went quiet within the horizon. */
  quietedShare: number
  /** Median weeks to quiet among those who got there, or null if none did. */
  medianWeeks: number | null
}

export function runCell(
  person: Person,
  policy: Policy,
  opts: { people: number; weeks: number; seed: number },
): Cell {
  const rand = mulberry32(opts.seed)
  const times: number[] = []
  for (let i = 0; i < opts.people; i++) {
    const t = weeksUntilQuiet(person, policy, opts.weeks, rand)
    if (t !== null) times.push(t)
  }
  times.sort((a, b) => a - b)
  return {
    person,
    policy,
    quietedShare: times.length / opts.people,
    medianWeeks: times.length ? times[Math.floor(times.length / 2)]! : null,
  }
}

export const NOT_USEFUL_RATES = [0.9, 0.7, 0.5, 0.3, 0.1]
export const ANSWER_RATES = [1, 0.5, 0.25]
export const QUIET_AFTER_CHOICES = [1, 2, 3, 4, 5]
export const HORIZON_WEEKS = 52
export const PEOPLE = 4000

export function runGrid(seed = 1): Cell[] {
  const cells: Cell[] = []
  for (const answerRate of ANSWER_RATES)
    for (const notUsefulRate of NOT_USEFUL_RATES)
      for (const quietAfter of QUIET_AFTER_CHOICES)
        cells.push(
          runCell(
            { answerRate, notUsefulRate },
            { quietAfter, windowDays: CALIBRATION_WINDOW_DAYS },
            { people: PEOPLE, weeks: HORIZON_WEEKS, seed },
          ),
        )
  return cells
}

/** The engine's rule against the same rule plus a minimum share of "not useful" answers. */
export function runShareComparison(minShare = 0.75, seed = 1): { current: Cell; withShare: Cell }[] {
  const out: { current: Cell; withShare: Cell }[] = []
  for (const answerRate of [1, 0.5])
    for (const notUsefulRate of NOT_USEFUL_RATES) {
      const person = { answerRate, notUsefulRate }
      const opts = { people: PEOPLE, weeks: HORIZON_WEEKS, seed }
      const base = { quietAfter: 3, windowDays: CALIBRATION_WINDOW_DAYS }
      out.push({
        current: runCell(person, base, opts),
        withShare: runCell(person, { ...base, minShare }, opts),
      })
    }
  return out
}
