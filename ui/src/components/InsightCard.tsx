import type { DayAnalysis, Insight } from '@engine/rulesEngine'
import { motion } from 'framer-motion'
import { accentFamily } from '../lib/accent'
import { duration, ease } from '../tokens/tokens'
import { ConfidenceMeter } from './ConfidenceMeter'
import { DayStrip } from './DayStrip'
import { EvidenceList } from './EvidenceList'
import { FixAction } from './FixAction'
import { SeverityTag } from './SeverityTag'

export interface InsightCardProps {
  insight: Insight
  /** The affected day. When given, the card shows its shape. */
  day?: DayAnalysis
  onApply?: () => void
  onUndo?: () => void
}

/**
 * The core of Lyra: one true thing about the week, the facts behind it
 * and one fix. Nothing else competes for attention on the card.
 */
export function InsightCard({ insight, day, onApply, onUndo }: InsightCardProps) {
  return (
    <motion.article
      className="ly-card"
      data-family={accentFamily(insight.ruleId)}
      data-severity={insight.severity}
      aria-labelledby={`insight-${insight.ruleId}-headline`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: duration.slow, ease: ease.out }}
    >
      <header className="ly-card__meta">
        <SeverityTag ruleId={insight.ruleId} severity={insight.severity} date={insight.affectedDate} />
        <ConfidenceMeter confidence={insight.confidence} />
      </header>

      {insight.isPendingInviteJudgment && (
        <p className="ly-chip">Depends on an invite you have not accepted</p>
      )}

      <h2 className="ly-card__headline" id={`insight-${insight.ruleId}-headline`}>{insight.headline}</h2>
      <p className="ly-card__body">{insight.body}</p>

      {day && (
        <DayStrip date={day.date} events={day.events} highlightIds={insight.affectedEventIds} ruleId={insight.ruleId} />
      )}

      <EvidenceList evidence={insight.evidence} />
      <FixAction key={insight.fix} fix={insight.fix} onApply={onApply} onUndo={onUndo} />
    </motion.article>
  )
}
