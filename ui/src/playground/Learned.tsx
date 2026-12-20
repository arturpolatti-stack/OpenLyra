import type { RuleId } from '@engine/rulesEngine'
import { QUIET_AFTER } from '@engine/calibration'
import { Button } from '../primitives'
import { ruleLabel } from '../lib/rules'
import { Block } from './Inspector'

/** What an answer just did, in the card's own words. Criticals are never quieted. */
export function feedbackMessage(ruleId: RuleId, severity: string, balance: number): string | undefined {
  if (balance === 0) return undefined
  if (balance < 0) return 'Noted. Lyra will not quiet this check.'
  if (severity === 'critical')
    return 'Noted. Lyra keeps telling you about critical days, whatever you answer.'
  const left = QUIET_AFTER - balance
  const what = ruleLabel(ruleId).toLowerCase()
  return left > 0
    ? `Noted. ${left} more "not useful" and Lyra stays quiet about warnings for ${what}.`
    : `Lyra will stay quiet about warnings for ${what}. Pick the week again to see it.`
}

/** What this person’s answers have changed, under the hood. */
export function Learned({
  quieted,
  answers,
  onReset,
}: {
  quieted: RuleId[]
  answers: number
  onReset: () => void
}) {
  return (
    <Block title="What Lyra has learned">
      <p className="ly-callout">
        {quieted.length
          ? `Quiet about: ${quieted.map(r => ruleLabel(r).toLowerCase()).join(', ')}.`
          : answers
            ? `${answers} answer${answers === 1 ? '' : 's'} so far. Nothing quieted yet.`
            : 'Nothing yet. Answer “Was this useful?” under the insight on the phone.'}
      </p>
      <p className="ly-fine">
        {QUIET_AFTER} “Not useful” answers quiet a warning. Critical days always speak. It stays on this page;
        nothing is uploaded.
      </p>
      {answers > 0 && (
        <Button kind="link" size="s" onClick={onReset}>
          Forget these answers
        </Button>
      )}
    </Block>
  )
}
