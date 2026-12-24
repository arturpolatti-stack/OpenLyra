/**
 * The person's own what-if rules, kept on the device.
 *
 * `DEFAULT_WHAT_IF_RULES` are only a starting point. What the person sets here
 * (or agrees to when Lyra asks whether a rule still holds) is stored, and
 * `whatIf` uses it from then on unless a call passes its own `rules`. Every
 * change is logged with who made it and what it replaced, so a rule that moved
 * can be moved back.
 *
 * Nothing in the engine changes these by itself. `setPersonRules` is called by
 * the host when the person says so.
 */

import { getStorage } from './storage'
import type { WhatIfRules } from './whatIf'

const RULES_KEY = 'lyra_whatif_rules'
const CHANGES_KEY = 'lyra_whatif_rule_changes'
const MAX_CHANGES = 100

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const isMinutes = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 24 * 60
const isWindow = (v: unknown): v is { start: string; end: string } =>
  typeof v === 'object' &&
  v !== null &&
  TIME_RE.test((v as { start: string }).start) &&
  TIME_RE.test((v as { end: string }).end) &&
  (v as { start: string }).start < (v as { end: string }).end

/** Keeps only well-formed fields of untrusted stored or supplied JSON. */
export function cleanPersonRules(input: unknown): Partial<WhatIfRules> {
  return clean(input)
}

function clean(input: unknown): Partial<WhatIfRules> {
  if (typeof input !== 'object' || input === null) return {}
  const r = input as Record<string, unknown>
  const out: Partial<WhatIfRules> = {}
  if (typeof r.dayStart === 'string' && TIME_RE.test(r.dayStart)) out.dayStart = r.dayStart
  if (typeof r.dayEnd === 'string' && TIME_RE.test(r.dayEnd)) out.dayEnd = r.dayEnd
  if (isMinutes(r.minFocusMin)) out.minFocusMin = r.minFocusMin
  if (isMinutes(r.maxMeetingRunMin)) out.maxMeetingRunMin = r.maxMeetingRunMin
  if (isMinutes(r.runGapMin)) out.runGapMin = r.runGapMin
  if (
    Array.isArray(r.workDays) &&
    r.workDays.length > 0 &&
    r.workDays.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
  ) {
    out.workDays = [...new Set(r.workDays as number[])].sort((a, b) => a - b)
  }
  if (
    Array.isArray(r.focusDays) &&
    r.focusDays.length > 0 &&
    r.focusDays.every(d => Number.isInteger(d) && d >= 0 && d <= 6)
  ) {
    out.focusDays = [...new Set(r.focusDays as number[])].sort((a, b) => a - b)
  }
  if (Array.isArray(r.noMeetingWindows) && r.noMeetingWindows.every(isWindow)) {
    out.noMeetingWindows = r.noMeetingWindows.map(w => ({ start: w.start, end: w.end }))
  }
  if (out.dayStart && out.dayEnd && out.dayStart >= out.dayEnd) {
    delete out.dayStart
    delete out.dayEnd
  }
  return out
}

/** What the person has changed from the defaults (empty when they have not). */
export function getPersonRuleOverrides(): Partial<WhatIfRules> {
  try {
    return clean(JSON.parse(getStorage().getItem(RULES_KEY) ?? '{}'))
  } catch {
    return {}
  }
}

export interface RuleChange {
  ts: number
  /** The field of `WhatIfRules` that changed. */
  field: keyof WhatIfRules
  /** The value before: `null` when it was the default. */
  from: unknown
  to: unknown
  /**
   * `person` set it directly; `revisit` is the person's answer to "does this rule still hold?";
   * `import` came from a rules file the person chose.
   */
  via: 'person' | 'revisit' | 'import'
}

/** Every change, newest first. */
export function getRuleChanges(): RuleChange[] {
  try {
    const parsed: unknown = JSON.parse(getStorage().getItem(CHANGES_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (c): c is RuleChange =>
          typeof c === 'object' && c !== null && typeof c.ts === 'number' && typeof c.field === 'string',
      )
      .reverse()
  } catch {
    return []
  }
}

/** Sets the given rules (malformed values are ignored) and logs each change. Returns what is now overridden. */
export function setPersonRules(
  patch: Partial<WhatIfRules>,
  via: RuleChange['via'] = 'person',
  now: number = Date.now(),
): Partial<WhatIfRules> {
  const accepted = clean(patch)
  const before = getPersonRuleOverrides()
  const after: Partial<WhatIfRules> = { ...before, ...accepted }
  // An empty `focusDays` is the person going back to "every day".
  const clearFocusDays =
    Array.isArray(patch.focusDays) && patch.focusDays.length === 0 && before.focusDays !== undefined
  if (clearFocusDays) delete after.focusDays
  const changes: RuleChange[] = (Object.keys(accepted) as Array<keyof WhatIfRules>)
    .filter(f => JSON.stringify(before[f]) !== JSON.stringify(accepted[f]))
    .map(field => ({ ts: now, field, from: before[field] ?? null, to: accepted[field], via }))
  if (clearFocusDays) changes.push({ ts: now, field: 'focusDays', from: before.focusDays, to: null, via })
  try {
    getStorage().setItem(RULES_KEY, JSON.stringify(after))
    if (changes.length > 0) {
      const log = getRuleChanges().reverse()
      getStorage().setItem(CHANGES_KEY, JSON.stringify([...log, ...changes].slice(-MAX_CHANGES)))
    }
  } catch {
    return before
  }
  return after
}

/** Back to the defaults. The change log is kept. */
export function resetPersonRules(): void {
  try {
    getStorage().removeItem(RULES_KEY)
  } catch {
    /* storage unavailable: nothing to reset */
  }
}
