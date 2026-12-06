/**
 * Pending-invite judgment: not accepted yet means not real yet.
 */

import type { CalendarEvent, WeekAnalysis } from './types'
import type { WeekPreScan } from './calendarPreScan'
import type { Copy } from './copy'
import { runCore } from './analysis'
import { buildPendingInviteInsight } from './insights'

/**
 * Pending-invite simulation wrapper around the core engine.
 *
 * 1. The baseline runs on confirmed events only — a pending (needsAction)
 *    invite contributes nothing to severity. Not yet accepted = not yet real.
 * 2. If pending invites exist and the baseline is not already critical,
 *    add them one at a time in chronological order; the first one that tips
 *    the analysis to critical is named in a pending-invite insight.
 * 3. A critical baseline always wins — a day that is already broken is the
 *    higher truth. Materially-same baseline and hypothetical → silence.
 */
export function runAnalysis(
  rawEvents: CalendarEvent[],
  preScan: WeekPreScan,
  copy: Copy,
): WeekAnalysis {
  const pending = rawEvents.filter(e => e.isPending === true)
  const confirmed = rawEvents.filter(e => e.isPending !== true)

  const baseline = runCore(confirmed, preScan, true, copy)
  if (pending.length === 0) return baseline.analysis

  // A critical baseline outranks any pending-invite judgment.
  if (baseline.analysis.insight.severity === 'critical') return baseline.analysis

  // Attribute by adding pending invites one at a time, chronologically.
  const chronological = [...pending].sort((a, b) =>
    `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`),
  )

  const added: CalendarEvent[] = []
  for (const pendingEvent of chronological) {
    added.push(pendingEvent)
    const hypothetical = runCore([...confirmed, ...added], preScan, false, copy)

    if (hypothetical.analysis.insight.severity === 'critical') {
      const confirmedById = new Map(confirmed.map(e => [e.id, e]))
      return {
        ...baseline.analysis,
        insight: buildPendingInviteInsight(pendingEvent, hypothetical.analysis.insight, confirmedById, copy),
        secondaryInsight: baseline.usedFallback
          ? baseline.analysis.secondaryInsight
          : baseline.analysis.insight,
      }
    }
  }

  // No pending invite tips the week to critical → silence is also a judgment.
  return baseline.analysis
}
