/**
 * Words for a `whatIf` result, for the person (not for an outside assistant:
 * this text names their events; use `toShareable` for that).
 *
 *   "Wednesday 11:00–11:30 works, at a price."
 *   "Leaves no free stretch of 2h or more in the day."
 *   "Overlaps "Planning" (14:30–18:00). You could move that one."
 *
 * Wording comes from the same `Copy` catalog as the rest of the engine; pass the
 * catalog the comparison was computed with, so alert text is in one language.
 */

import { EN_COPY, type Copy } from './copy'
import type { WhatIfCopy } from './copy/types'
import { EN_WHAT_IF_COPY } from './copy/whatIf'
import type { Comparison, Impact } from './whatIf'
import { formatDuration } from './time'

export interface ImpactText {
  /** "Wednesday 11:00–11:30". */
  slot: string
  /** "Fits" / "Costs something" / "Blocked". */
  status: string
  verdict: Impact['verdict']
  headline: string
  /** What the slot would break or run into, one sentence each. */
  reasons: string[]
  /** What it would clear. */
  clears: string[]
}

export interface ComparisonText {
  /** One sentence: the cleanest slot, the cheapest when none is clean, or that none fits. */
  summary: string
  slots: ImpactText[]
}

const wording = (copy: Copy): WhatIfCopy => copy.whatIf ?? EN_COPY.whatIf!

export function describeImpact(impact: Impact, copy: Copy = EN_COPY): ImpactText {
  const w = wording(copy)
  const { date, endDate, startTime, endTime } = impact.slot
  // Past midnight, the end names its own day: "Tue 23:00–Wed 01:00".
  const slot = w.slot(
    copy.dayLabel(date),
    startTime,
    endDate ? `${copy.dayLabel(endDate)} ${endTime}` : endTime,
  )
  const reasons: string[] = []

  for (const rule of impact.rules) {
    if (!rule.caused) continue
    if (rule.rule === 'focus') {
      const wanted = formatDuration(rule.limit)
      reasons.push(
        impact.focusStretches.before > 0 && impact.focusStretches.after === 0
          ? w.reasons.noFreeStretch(wanted)
          : w.reasons.focusShrinks(formatDuration(rule.before), formatDuration(rule.after), wanted),
      )
    } else if (rule.rule === 'window') {
      for (const range of rule.detail ?? []) reasons.push(w.reasons.window(range))
    } else {
      reasons.push(w.reasons.run(formatDuration(rule.after), formatDuration(rule.limit)))
    }
  }
  for (const c of impact.conflicts) {
    reasons.push(
      c.multiDay
        ? (w.reasons.multiDay ?? EN_WHAT_IF_COPY.reasons.multiDay!)(c.title)
        : c.allDay
          ? (w.reasons.awayDay ?? EN_WHAT_IF_COPY.reasons.awayDay!)(c.title)
          : c.pending
            ? (w.reasons.pendingOverlap ?? EN_WHAT_IF_COPY.reasons.pendingOverlap!)(
                c.title,
                c.startTime,
                c.endTime,
              )
            : (c.movable ? w.reasons.overlapMovable : w.reasons.overlapFixed)(
                c.title,
                c.startTime,
                c.endTime,
              ),
    )
  }
  if (impact.offHours?.outsideHours)
    reasons.push((w.reasons.outsideHours ?? EN_WHAT_IF_COPY.reasons.outsideHours!)(startTime, endTime))
  if (impact.offHours?.nonWorkDay)
    reasons.push((w.reasons.nonWorkDay ?? EN_WHAT_IF_COPY.reasons.nonWorkDay!)(copy.dayLabel(date)))
  // An alert the slot creates is already a sentence in the person's language.
  for (const { flag } of impact.newFlags) reasons.push(flag.detail)

  return {
    slot,
    status: w.status[impact.verdict],
    verdict: impact.verdict,
    headline: w.headline[impact.verdict](slot),
    reasons,
    clears: impact.clearedFlags.map(({ flag }) => w.reasons.clears(flag.title)),
  }
}

export function describeComparison(comparison: Comparison, copy: Copy = EN_COPY): ComparisonText {
  const w = wording(copy)
  const slots = comparison.ranked.map(i => describeImpact(i, copy))
  const [first] = slots
  let summary: string
  if (!first) summary = w.comparison.empty
  else if (comparison.best)
    summary = w.comparison.best(slots[comparison.ranked.indexOf(comparison.best)].slot)
  else if (first.verdict === 'costly') summary = w.comparison.leastBad(first.slot)
  else summary = w.comparison.none
  return { summary, slots }
}
