import { useMemo, useState } from 'react'
import type { CalendarEvent } from '@engine/rulesEngine'
import type { EventClass } from '@engine/types'
import { createMemoryStorage } from '@engine/storage'
import {
  answerClassQuestion,
  classQuestions,
  describeClassQuestion,
  skipClassQuestion,
  type ClassQuestion,
} from '@engine/classQuestions'
import { EN_COPY } from '@engine/copy'
import { Button, ClassQuestionCard } from '../components'
import { withStore } from './analyze'

/**
 * "What kind of event is this?" For the titles Lyra cannot tell, it asks instead of guessing. The
 * answer is stored as a correction and also teaches the words in the title. Everything lives in this
 * panel's own in-memory store: nothing is stored in the browser or sent anywhere.
 */
export function ClassQuestionsPanel({ events }: { events: CalendarEvent[] }) {
  const [store, setStore] = useState(createMemoryStorage)
  const [note, setNote] = useState('')
  const [version, setVersion] = useState(0)
  const questions = useMemo(() => withStore(store, () => classQuestions(events)), [events, store, version])
  const bump = () => setVersion(v => v + 1)

  const answer = (q: ClassQuestion, cls: EventClass) => {
    withStore(store, () => answerClassQuestion(q, cls))
    setNote(
      `Noted: “${q.title}” is ${EN_COPY.eventClassLabels[cls].toLowerCase()}. Lyra will know it from now on.`,
    )
    bump()
  }
  const skip = (q: ClassQuestion) => {
    withStore(store, () => skipClassQuestion(q))
    setNote(`Noted. Lyra will not ask about “${q.title}” again.`)
    bump()
  }
  const forget = () => {
    setStore(createMemoryStorage())
    setNote('')
  }

  return (
    <section aria-labelledby="classq-title" className="pg-classq">
      <h2 id="classq-title" className="ly-eyebrow" data-tone="muted">
        What kind of event is this?
      </h2>
      <p className="ly-lead pg-lede">
        Some titles tell Lyra nothing, and it stays quiet about them. Instead of guessing, it asks, at most
        three questions a week. Your answer stays in this tab.
      </p>
      {questions.length === 0 ? (
        <p className="ly-logic" role="status">
          Nothing to ask about this week.
        </p>
      ) : (
        <div className="pg-classq__list">
          {questions.map(q => (
            <ClassQuestionCard
              key={q.title}
              text={describeClassQuestion(q, EN_COPY)}
              onAnswer={cls => answer(q, cls)}
              onSkip={() => skip(q)}
            />
          ))}
        </div>
      )}
      <p className="ly-logic pg-classq__note" role="status" aria-live="polite">
        {note}
      </p>
      <Button kind="link" onClick={forget}>
        Forget what it learned
      </Button>
    </section>
  )
}
