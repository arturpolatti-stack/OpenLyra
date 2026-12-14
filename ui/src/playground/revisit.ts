import type { RuleName, WhatIfRules } from '@engine/whatIf'
import type { Relaxation } from '@engine/ruleRevisit'

const hm = (min: number) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h === 0 ? `${m} min` : m === 0 ? `${h}h` : `${h}h ${m}m`
}

export interface RevisitText {
  /** What the person has been doing. */
  question: string
  /** What Lyra would change, from their own numbers; absent when it has nothing to propose. */
  suggestion?: string
}

/** The "does this rule still hold?" card, in words. `rules` are the person's rules as they stand now. */
export function describeRevisit(
  rule: RuleName,
  count: number,
  rules: WhatIfRules,
  relaxation: Relaxation | null,
): RevisitText {
  const times = `${count} exceptions`
  if (rule === 'focus') {
    return {
      question: `You made ${times} to “keep a free stretch of at least ${hm(rules.minFocusMin)}”. Does it still hold?`,
      suggestion:
        relaxation?.value !== undefined
          ? `Lyra suggests ${hm(relaxation.value)}, the least you accepted.`
          : undefined,
    }
  }
  if (rule === 'run') {
    return {
      question: `You made ${times} to “at most ${hm(rules.maxMeetingRunMin)} of back-to-back meetings”. Does it still hold?`,
      suggestion:
        relaxation?.value !== undefined
          ? `Lyra suggests ${hm(relaxation.value)}, the longest you accepted.`
          : undefined,
    }
  }
  const windows = rules.noMeetingWindows.map(w => `${w.start}–${w.end}`).join(', ')
  return {
    question: `You made ${times} to “no meetings ${windows}”. Does it still hold?`,
    suggestion: relaxation?.windows
      ? `Lyra suggests dropping ${relaxation.windows.join(', ').replace(/-/g, '–')}.`
      : undefined,
  }
}
