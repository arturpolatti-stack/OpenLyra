import type { InsightVerdict } from '@engine/calibration'
import { Button } from '../primitives'
import './FeedbackBar.css'

export interface FeedbackBarProps {
  /** Called with the person's answer. The component keeps no state of its own. */
  onVerdict: (verdict: InsightVerdict) => void
  /** What the last answer did, announced politely ("Noted. 2 more and Lyra stays quiet about this."). */
  note?: string
}

/**
 * "Was this useful?" Two small buttons under the insight. The answers calibrate
 * the rules for this person only: they stay on the device.
 */
export function FeedbackBar({ onVerdict, note }: FeedbackBarProps) {
  return (
    <div className="ly-feedback" role="group" aria-label="Was this insight useful?">
      <div className="ly-feedback__row">
        <span className="ly-fn-s ly-c2">Was this useful?</span>
        <span className="ly-feedback__btns">
          <Button kind="secondary" size="s" onClick={() => onVerdict('useful')}>
            Useful
          </Button>
          <Button kind="secondary" size="s" onClick={() => onVerdict('not_useful')}>
            Not useful
          </Button>
        </span>
      </div>
      <p className="ly-note ly-feedback__note" role="status" aria-live="polite">
        {note ?? ''}
      </p>
    </div>
  )
}
