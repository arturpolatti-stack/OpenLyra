import type { DayAnalysis, Insight } from '@engine/rulesEngine'
import { ConfidenceMeter } from './ConfidenceMeter'
import { DayTimeline } from './DayTimeline'
import { FixAction } from './FixAction'
import { RuleEyebrow } from './RuleEyebrow'
import { WhyList } from './WhyList'
import { Chip } from './Chip'
import { stagger } from '../lib/stagger'

export interface InsightCardProps {
  insight: Insight
  /** The affected day. When given, the card shows its timeline. */
  day?: DayAnalysis
  /** Rules that stayed quiet this week, for the footer line. */
  silentRules?: number
  onApply?: () => void
  onUndo?: () => void
}

/**
 * The core of Lyra: one true thing about the week, the facts behind it and
 * one fix. Each part rises in after the one before it.
 */
export function InsightCard({ insight, day, silentRules, onApply, onUndo }: InsightCardProps) {
  const headingId = `insight-${insight.ruleId}-${insight.affectedDate}`
  return (
    <article className="ly-insight" aria-labelledby={headingId}>
      <header className="ly-insight__head">
        <div className="ly-insight__meta" {...stagger(0)}>
          <RuleEyebrow ruleId={insight.ruleId} severity={insight.severity} date={insight.affectedDate} />
          <ConfidenceMeter confidence={insight.confidence} />
        </div>
        {insight.isPendingInviteJudgment && (
          <div {...stagger(1)}>
            <Chip tone="raised">Depends on an invite you have not accepted</Chip>
          </div>
        )}
        <h2 className="ly-h1" id={headingId} {...stagger(1)}>
          {insight.headline}
        </h2>
        <p className="ly-lead" {...stagger(2)}>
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
        <WhyList evidence={insight.evidence} />
      </div>
      <div {...stagger(5)}>
        <FixAction key={insight.fix} fix={insight.fix} onApply={onApply} onUndo={onUndo} />
      </div>
      {silentRules !== undefined && (
        <p className="ly-logic" {...stagger(6)}>
          1 insight · {silentRules} rules silent
        </p>
      )}
    </article>
  )
}
