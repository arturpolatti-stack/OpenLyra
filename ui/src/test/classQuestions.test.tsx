import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EN_COPY } from '@engine/copy'
import { ClassQuestionCard } from '../components'
import { ClassQuestionsPanel } from '../playground/ClassQuestionsPanel'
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

  it('passes back "none of these"', () => {
    const onSkip = vi.fn()
    render(<ClassQuestionCard text={text} onAnswer={() => {}} onSkip={onSkip} />)
    fireEvent.click(screen.getByRole('button', { name: 'None of these' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })
})

describe('ClassQuestionsPanel', () => {
  const events = sampleWeeks.find(w => w.id === 'wall')!.events

  it('asks about a title Lyra cannot tell, and stops asking once it is answered', () => {
    render(<ClassQuestionsPanel events={events} />)
    expect(screen.getByText(/What kind of event is “Hiring loop”/)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: EN_COPY.eventClassLabels['collaborative'] })[0])
    expect(screen.queryByText(/What kind of event is “Hiring loop”/)).toBeNull()
    expect(
      screen.getByText(
        new RegExp(`Noted: “Hiring loop” is ${EN_COPY.eventClassLabels['collaborative'].toLowerCase()}`),
      ),
    ).toBeTruthy()
  })

  it('"None of these" is remembered, and "Forget what it learned" brings the question back', () => {
    render(<ClassQuestionsPanel events={events} />)
    fireEvent.click(screen.getByRole('button', { name: 'None of these' }))
    expect(screen.queryByText(/What kind of event is “Hiring loop”/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Forget what it learned' }))
    expect(screen.getByText(/What kind of event is “Hiring loop”/)).toBeTruthy()
  })

  it('says so when there is nothing to ask', () => {
    render(<ClassQuestionsPanel events={sampleWeeks.find(w => w.id === 'quiet')!.events} />)
    expect(screen.getByText('Nothing to ask about this week.')).toBeTruthy()
  })
})
