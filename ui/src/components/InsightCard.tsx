import type { DayAnalysis, Insight } from '@engine/rulesEngine'
import type { InsightVerdict } from '@engine/calibration'
import { Badge } from '../primitives'
import { DateLine } from './DateLine'
import { DayTimeline } from './DayTimeline'
import { FeedbackBar } from './FeedbackBar'
import { FixAction } from './FixAction'
import { WhyList } from './WhyList'
import { longDate } from '../lib/format'
import { RULES } from '../lib/rules'
import { stagger } from '../lib/stagger'
import './InsightCard.css'

export interface InsightCardProps {
  insight: Insight
  /** The affected day. When given, the card draws its timeline to scale. */
  day?: DayAnalysis
  /** Rules that stayed quiet this week, for the closing line. */
  silentRules?: number
  /** Where a confirmed change is read back from. */
  calendar?: string
  onApply?: () => void
  onUndo?: () => void
  /** When given, the card asks whether the insight was useful. */
  onFeedback?: (verdict: InsightVerdict) => void
  /** What the last answer did, shown under the question. */
  feedbackNote?: string
}

/**
 * The core of Lyra: one true thing about the week, the facts behind it and
 * one change, reviewed before it happens. Each part rises in after the one
 * before it.
 */
export function InsightCard({
  insight,
  day,
  silentRules,
  calendar,
  onApply,
  onUndo,
  onFeedback,
  feedbackNote,
}: InsightCardProps) {
  const headingId = `insight-${insight.ruleId}-${insight.affectedDate}`
  const affected = day?.events.filter(e => insight.affectedEventIds.includes(e.id)) ?? []
  const details: Array<[string, string]> = [
    ['Day', longDate(insight.affectedDate)],
    ...(affected.length
      ? ([[affected.length === 1 ? 'Event' : 'Events', affected.map(e => e.title).join(', ')]] as Array<
          [string, string]
        >)
      : []),
    ['Lyra changes', 'Only what this fix names'],
  ]

  return (
    <article className="ly-insight" aria-labelledby={headingId}>
      <header className="ly-insight__head">
        <div {...stagger(0)}>
          <DateLine date={insight.affectedDate} severity={insight.severity} ruleId={insight.ruleId} />
        </div>
        {insight.isPendingInviteJudgment && (
          <div {...stagger(1)}>
            <Badge>Depends on an invite you have not accepted</Badge>
          </div>
        )}
        <h2 className="ly-title" id={headingId} {...stagger(1)}>
          {insight.headline}
        </h2>
        <p className="ly-callout" {...stagger(2)}>
          {insight.body}
        </p>
      </header>

      {day && (
        <div {...stagger(3)}>
          <DayTimeline
            date={day.date}
            events={day.events}
            flaggedIds={insight.affectedEventIds}
            ruleId={insight.ruleId}
            severity={insight.severity}
          />
        </div>
      )}
      <div {...stagger(4)}>
        <WhyList evidence={insight.evidence} confidence={insight.confidence} />
      </div>
      <div {...stagger(5)}>
        <FixAction
          key={insight.fix}
          fix={insight.fix}
          details={details}
          calendar={calendar}
          onApply={onApply}
          onUndo={onUndo}
        />
      </div>
      {onFeedback && (
        <div {...stagger(6)}>
          <FeedbackBar onVerdict={onFeedback} note={feedbackNote} />
        </div>
      )}
      {silentRules !== undefined && (
        <p className="ly-fine ly-insight__foot" {...stagger(7)}>
          Lyra ran all {RULES.length} checks. {silentRules} found nothing.
        </p>
      )}
    </article>
  )
}
