import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EN_COPY } from '@engine/copy'
import { ClassQuestionCard } from '../components'
import { useState } from 'react'
import { classQuestions } from '@engine/classQuestions'
import { ClassQuestionsPanel } from '../playground/ClassQuestionsPanel'
import { analyzeCalibrated, withClassAnswers, type ClassAnswer } from '../playground/analyze'
import { sampleWeeks } from '../playground/weeks'

const text = {
  prompt: 'What kind of event is “Zorbing”?',
  context: 'Tuesday 14:00–15:00',
  options: [
    { class: 'deep-work' as const, label: 'Deep work' },
    { class: 'recovery' as const, label: 'Recovery' },
  ],
  skipLabel: 'None of these',
}

describe('ClassQuestionCard', () => {
  it('asks, and passes back the class that was picked', () => {
    const onAnswer = vi.fn()
    render(<ClassQuestionCard text={text} onAnswer={onAnswer} onSkip={() => {}} />)
    expect(screen.getByRole('group', { name: text.prompt })).toBeTruthy()
    expect(screen.getByText('Tuesday 14:00–15:00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Recovery' }))
    expect(onAnswer).toHaveBeenCalledWith('recovery')
  })

  it('shows which other title an answer helps with, and nothing when there is none', () => {
    const { rerender } = render(
      <ClassQuestionCard
        text={{ ...text, hint: 'Also helps with “Zorbing notes”.' }}
        onAnswer={() => {}}
        onSkip={() => {}}
      />,
    )
    expect(screen.getByText('Also helps with “Zorbing notes”.')).toBeTruthy()
    rerender(<ClassQuestionCard text={text} onAnswer={() => {}} onSkip={() => {}} />)
    expect(screen.queryByText(/Also helps/)).toBeNull()
  })

  it('passes back "none of these"', () => {
    const onSkip = vi.fn()
    render(<ClassQuestionCard text={text} onAnswer={() => {}} onSkip={onSkip} />)
    fireEvent.click(screen.getByRole('button', { name: 'None of these' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })
})

describe('ClassQuestionsPanel', () => {
  const events = sampleWeeks.find(w => w.id === 'wall')!.events
  const collaborative = EN_COPY.eventClassLabels['collaborative']

  /** The page keeps the answers; this is the smallest page that does. */
  function Page({ week = events }: { week?: typeof events }) {
    const [answers, setAnswers] = useState<ClassAnswer[]>([])
    return (
      <ClassQuestionsPanel
        events={week}
        answers={answers}
        onAnswer={(question, cls) => setAnswers(a => [...a, { question, cls }])}
        onForget={() => setAnswers([])}
        effect={answers.some(a => a.cls) ? 'EFFECT' : undefined}
      />
    )
  }

  it('asks about a title Lyra cannot tell, and stops asking once it is answered', () => {
    render(<Page />)
    expect(screen.getByText(/What kind of event is “Hiring loop”/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: collaborative })[0])
    expect(screen.queryByText(/What kind of event is “Hiring loop”/)).toBeNull()
    expect(
      screen.getByText(new RegExp(`Noted: “Hiring loop” is ${collaborative.toLowerCase()}`)),
    ).toBeTruthy()
    expect(screen.getByText(/EFFECT/)).toBeTruthy()
  })

  it('"None of these" is remembered, and "Forget what it learned" brings the question back', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'None of these' }))
    expect(screen.queryByText(/What kind of event is “Hiring loop”/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Forget what it learned' }))
    expect(screen.getByText(/What kind of event is “Hiring loop”/)).toBeTruthy()
  })

  it('says so when there is nothing to ask', () => {
    render(<Page week={sampleWeeks.find(w => w.id === 'quiet')!.events} />)
    expect(screen.getByText('Nothing to ask about this week.')).toBeTruthy()
  })
})

describe('class answers in the week analysis', () => {
  const events = sampleWeeks.find(w => w.id === 'wall')!.events

  it('an answer is stored as a correction for the run, and a fresh run does not keep it', () => {
    const [q] = withClassAnswers([], () => classQuestions(events))
    expect(q.title).toBe('Hiring loop')
    expect(
      withClassAnswers([{ question: q, cls: 'collaborative' }], () => classQuestions(events)),
    ).toHaveLength(0)
    expect(withClassAnswers([], () => classQuestions(events))[0].title).toBe('Hiring loop')
  })

  it('analyzeCalibrated reads the answers: calling a review “social” changes what the week says', () => {
    const travel = sampleWeeks.find(w => w.id === 'travel')!.events
    const [q] = withClassAnswers([], () => classQuestions(travel))
    expect(q.title).toBe('Client review')
    const before = analyzeCalibrated(travel, []).analysis.insight
    const after = analyzeCalibrated(travel, [], [{ question: q, cls: 'social' }]).analysis.insight
    expect(before.ruleId).toBe('impossible_transition')
    expect(after.ruleId).not.toBe(before.ruleId)
  })
})
