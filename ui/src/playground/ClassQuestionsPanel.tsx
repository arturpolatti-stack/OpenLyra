import { useMemo } from 'react'
import type { CalendarEvent } from '@engine/rulesEngine'
import type { EventClass } from '@engine/types'
import { classQuestions, describeClassQuestion, type ClassQuestion } from '@engine/classQuestions'
import { EN_COPY } from '@engine/copy'
import { ClassQuestionCard } from '../components'
import { Button } from '../primitives'
import { withClassAnswers, type ClassAnswer } from './analyze'

export interface ClassQuestionsPanelProps {
  events: CalendarEvent[]
  /** What has been answered so far. The page keeps it, so the week's insight can read it too. */
  answers: readonly ClassAnswer[]
  onAnswer: (question: ClassQuestion, cls: EventClass | null) => void
  onForget: () => void
  /** What the answers did to the week's insight, in words. Empty until one is a class. */
  effect?: string
}

const noteFor = (a: ClassAnswer): string =>
  a.cls
    ? `Noted: “${a.question.title}” is ${EN_COPY.eventClassLabels[a.cls].toLowerCase()}. Lyra will know it from now on.`
    : `Noted. Lyra will not ask about “${a.question.title}” again.`

/**
 * "What kind of event is this?" For the titles Lyra cannot tell, it asks instead of guessing. The
 * answer is stored as a correction and also teaches the words in the title. The answers live in the
 * page's state and go into a fresh in-memory store on each run: nothing is stored in the browser or
 * sent anywhere.
 */
export function ClassQuestionsPanel({
  events,
  answers,
  onAnswer,
  onForget,
  effect,
}: ClassQuestionsPanelProps) {
  const questions = useMemo(() => withClassAnswers(answers, () => classQuestions(events)), [events, answers])
  const last = answers[answers.length - 1]

  return (
    <section aria-labelledby="classq-title" className="pg-block pg-classq">
      <h4 id="classq-title" className="pg-h4">
        {questions.length === 0
          ? 'Titles Lyra asks about'
          : `Lyra isn’t sure about ${questions.length} ${questions.length === 1 ? 'title' : 'titles'}`}
      </h4>
      <p className="ly-callout">
        Some titles tell Lyra nothing, and it stays quiet about them. Instead of guessing, Lyra asks at most
        three questions a week. An answer can change the insight, and it stays on this page.
      </p>
      {questions.length === 0 ? (
        <p className="ly-fn ly-c2" role="status">
          Nothing to ask about this week.
        </p>
      ) : (
        <div className="pg-classq__list">
          {questions.map(q => (
            <ClassQuestionCard
              key={q.title}
              text={describeClassQuestion(q, EN_COPY)}
              onAnswer={cls => onAnswer(q, cls)}
              onSkip={() => onAnswer(q, null)}
            />
          ))}
        </div>
      )}
      <p className="ly-note pg-classq__note" role="status" aria-live="polite">
        {last ? noteFor(last) : ''} {effect ?? ''}
      </p>
      {answers.length > 0 && (
        <Button kind="link" size="s" onClick={onForget}>
          Forget what it learned
        </Button>
      )}
    </section>
  )
}
