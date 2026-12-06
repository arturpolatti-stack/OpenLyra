import type { WeekAnalysis } from '@engine/rulesEngine'

/**
 * The engine always returns an insight. When nothing survives triage it
 * returns a calm one that points at no event. That is the quiet week.
 */
export function isQuietWeek(analysis: WeekAnalysis): boolean {
  return analysis.insight.affectedEventIds.length === 0 && analysis.insight.severity !== 'critical'
}
