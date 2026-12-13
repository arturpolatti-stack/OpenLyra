import type { InsightVerdict } from '@engine/calibration'
import { Button } from './Button'

export interface FeedbackBarProps {
  /** Called with the person's answer. The component keeps no state of its own. */
  onVerdict: (verdict: InsightVerdict) => void
  /** What the last answer did, announced politely ("Noted. 2 more and Lyra stays quiet about this."). */
  note?: string
}

/**
 * "Was this useful?" Two quiet buttons under the insight. The answers calibrate
 * the rules for this person only: they stay on the device.
 */
export function FeedbackBar({ onVerdict, note }: FeedbackBarProps) {
  return (
    <div className="ly-feedback" role="group" aria-label="Was this insight useful?">
      <span className="ly-feedback__q">Was this useful?</span>
      <Button kind="ghost" onClick={() => onVerdict('useful')}>
        Useful
      </Button>
      <Button kind="ghost" onClick={() => onVerdict('not_useful')}>
        Not useful
      </Button>
      <p className="ly-logic ly-feedback__note" role="status" aria-live="polite">
        {note ?? ''}
      </p>
    </div>
  )
}
