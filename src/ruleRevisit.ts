/**
 * Closing the loop on "does this rule still hold?".
 *
 * `rulesToRevisit` says a rule keeps being set aside. This module turns that
 * into a question the person can answer in three ways, and only they answer it:
 *
 *   keep     the rule stays as it is; the question is not asked again for these exceptions
 *   relax    the rule moves to the value their own exceptions suggest (`proposeRelaxation`)
 *   off      the rule stops applying
 *
 * Lyra proposes; it never changes a rule on its own. Every change is logged
 * (`getRuleChanges`) and `setPersonRules` or `resetPersonRules` can put it back.
 */

import { countedExceptions, dismissRevisit, EXCEPTIONS_BEFORE_ASKING } from './decisions'
import { DEFAULT_WHAT_IF_RULES, type RuleName, type WhatIfRules } from './whatIf'
import { getPersonRuleOverrides, setPersonRules } from './personRules'

export type RevisitAnswer = 'keep' | 'relax' | 'off'

export interface Relaxation {
  rule: RuleName
  /** How many of the person's exceptions this is based on. */
  basedOn: number
  /** The rule as it is now, and as it would become. */
  from: Partial<WhatIfRules>
  to: Partial<WhatIfRules>
  /** The number the exceptions point to (minutes), for wording: the least free time they accepted, or the longest run. */
  value?: number
  /** The windows that would stop applying. */
  windows?: string[]
}

const STEP = 15
const current = (): WhatIfRules => ({ ...DEFAULT_WHAT_IF_RULES, ...getPersonRuleOverrides() })

/**
 * What the person's own exceptions suggest for a rule, or null when there is nothing to propose (fewer than
 * three exceptions, or the exceptions do not point past the current value).
 *
 *  focus   the least free time they accepted, rounded down to 15 minutes
 *  run     the longest run of meetings they accepted, rounded up to 15 minutes
 *  window  the windows they put meetings in stop applying
 */
export function proposeRelaxation(rule: RuleName, now: number = Date.now()): Relaxation | null {
  const exceptions = countedExceptions(rule, now)
  if (exceptions.length < EXCEPTIONS_BEFORE_ASKING) return null
  const rules = current()
  const base = { rule, basedOn: exceptions.length }

  if (rule === 'focus') {
    const seen = exceptions.map(e => e.measured?.focus).filter((n): n is number => typeof n === 'number')
    if (seen.length === 0) return null
    const value = Math.floor(Math.min(...seen) / STEP) * STEP
    if (value >= rules.minFocusMin) return null
    return { ...base, from: { minFocusMin: rules.minFocusMin }, to: { minFocusMin: value }, value }
  }
  if (rule === 'run') {
    const seen = exceptions.map(e => e.measured?.run).filter((n): n is number => typeof n === 'number')
    if (seen.length === 0) return null
    const value = Math.ceil(Math.max(...seen) / STEP) * STEP
    if (value <= rules.maxMeetingRunMin) return null
    return {
      ...base,
      from: { maxMeetingRunMin: rules.maxMeetingRunMin },
      to: { maxMeetingRunMin: value },
      value,
    }
  }
  const hit = new Set(exceptions.flatMap(e => e.windows ?? []))
  const dropped = rules.noMeetingWindows.filter(w => hit.has(`${w.start}-${w.end}`))
  if (dropped.length === 0) return null
  return {
    ...base,
    from: { noMeetingWindows: rules.noMeetingWindows },
    to: { noMeetingWindows: rules.noMeetingWindows.filter(w => !dropped.includes(w)) },
    windows: dropped.map(w => `${w.start}-${w.end}`),
  }
}

/** What "off" means for each rule. */
function switchedOff(rule: RuleName): Partial<WhatIfRules> {
  if (rule === 'focus') return { minFocusMin: 0 }
  if (rule === 'run') return { maxMeetingRunMin: 24 * 60 }
  return { noMeetingWindows: [] }
}

/**
 * The person's answer. Records it, changes the rule only for `relax` (when there is a proposal) or `off`, and
 * stops asking about the exceptions made so far. Returns the rules now overridden, or null when `relax` had
 * nothing to apply (nothing changes and the question stays open).
 */
export function answerRevisit(
  rule: RuleName,
  answer: RevisitAnswer,
  now: number = Date.now(),
): Partial<WhatIfRules> | null {
  if (answer === 'keep') {
    dismissRevisit(rule, now)
    return getPersonRuleOverrides()
  }
  const patch = answer === 'off' ? switchedOff(rule) : proposeRelaxation(rule, now)?.to
  if (!patch) return null
  const after = setPersonRules(patch, 'revisit', now)
  dismissRevisit(rule, now)
  return after
}
