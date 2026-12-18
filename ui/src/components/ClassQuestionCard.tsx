import type { EventClass } from '@engine/types'
import type { ClassQuestionText } from '@engine/classQuestions'
import { Button } from './Button'

export interface ClassQuestionCardProps {
  /** The question in words: `describeClassQuestion(question, copy)`. */
  text: ClassQuestionText
  /** The person picked a class. The component keeps no state of its own. */
  onAnswer: (cls: EventClass) => void
  /** "None of these": Lyra does not ask about this title again. */
  onSkip: () => void
}

/**
 * "What kind of event is “Zorbing”?" Lyra stays silent about titles it cannot tell; this is how
 * it asks instead. Only the person answers, and the answer is theirs to take back.
 */
export function ClassQuestionCard({ text, onAnswer, onSkip }: ClassQuestionCardProps) {
  return (
    <div className="ly-card ly-classq" role="group" aria-label={text.prompt}>
      <p className="ly-classq__prompt">{text.prompt}</p>
      <p className="ly-logic ly-classq__context">{text.context}</p>
      {text.hint && <p className="ly-logic ly-classq__context">{text.hint}</p>}
      <div className="ly-classq__options">
        {text.options.map(o => (
          <Button key={o.class} kind="ghost" onClick={() => onAnswer(o.class)}>
            {o.label}
          </Button>
        ))}
      </div>
      <Button kind="link" onClick={onSkip}>
        {text.skipLabel}
      </Button>
    </div>
  )
}
