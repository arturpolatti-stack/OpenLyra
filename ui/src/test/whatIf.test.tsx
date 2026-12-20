import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SlotComparison } from '../components'
import { WhatIfPanel } from '../playground/WhatIfPanel'
import { analyzeFresh, compareFresh } from '../playground/analyze'
import { sampleWeeks } from '../playground/weeks'

const events = sampleWeeks.find(w => w.id === 'wall')!.events

describe('compareFresh', () => {
  it('compares the slots against the week and leaves out a row whose end is not after its start', () => {
    const r = compareFresh(events, [
      { date: '2026-06-02', startTime: '10:00', endTime: '10:30' },
      { date: '2026-06-02', startTime: '11:00', endTime: '10:00' },
    ])
    expect(r.skipped).toBe(1)
    expect(r.comparison.slots).toHaveLength(1)
  })

  it('uses the person’s rules', () => {
    const slot = [{ date: '2026-06-02', startTime: '12:00', endTime: '12:30' }]
    const withWindow = compareFresh(events, slot, { noMeetingWindows: [{ start: '12:00', end: '13:00' }] })
    expect(withWindow.comparison.slots[0].reasons.join(' ')).toContain('12:00-13:00')
    const without = compareFresh(events, slot, { noMeetingWindows: [] })
    expect(without.comparison.slots[0].reasons.join(' ')).not.toContain('12:00-13:00')
  })
})

describe('SlotComparison', () => {
  it('shows the summary, each time with its status and its reasons', () => {
    const { comparison } = compareFresh(events, [
      { date: '2026-06-02', startTime: '10:00', endTime: '10:30' },
      { date: '2026-06-01', startTime: '12:00', endTime: '12:30' },
    ])
    render(<SlotComparison comparison={comparison} />)
    expect(screen.getByRole('status').textContent).toBe(comparison.summary)
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(2)
    for (const s of comparison.slots) expect(screen.getByText(s.slot)).toBeTruthy()
  })
})

describe('WhatIfPanel', () => {
  it('renders three times and updates when a rule changes', () => {
    render(<WhatIfPanel events={events} />)
    expect(screen.getByRole('heading', { name: 'An assistant asks' })).toBeTruthy()
    expect(screen.getByText('“What if the meeting goes here?”')).toBeTruthy()
    expect(screen.getAllByLabelText(/Start of time/)).toHaveLength(3)
    fireEvent.change(screen.getByLabelText('Start of time 1'), { target: { value: '12:15' } })
    fireEvent.change(screen.getByLabelText('End of time 1'), { target: { value: '12:45' } })
    expect(screen.getAllByText(/Hiring loop/).length).toBeGreaterThan(0)
  })

  it('offers every working day of the week, not only the days that have events', () => {
    render(<WhatIfPanel events={events} />)
    expect(screen.getByLabelText('Day for time 1').querySelectorAll('option')).toHaveLength(5)
  })

  it('says when a row is left out', () => {
    render(<WhatIfPanel events={events} />)
    fireEvent.change(screen.getByLabelText('End of time 1'), { target: { value: '08:00' } })
    expect(screen.getByRole('alert').textContent).toContain('left out')
  })
})

describe('the "One good block" sample week', () => {
  const block = sampleWeeks.find(w => w.id === 'block')!

  it('starts the panel with the story: one time that splits the block, one that fits, one in the lunch window', () => {
    render(<WhatIfPanel events={block.events} slots={block.whatIf} />)
    expect(screen.getByRole('status').textContent).toBe('Friday 10:00–10:30 is the cleanest option.')
    expect(screen.getAllByText('Fits')).toHaveLength(1)
    expect(screen.getByText('Leaves no free stretch of 2h or more in the day.')).toBeTruthy()
    expect(screen.getByText('Lands in 12:00-13:00, which you keep free of meetings.')).toBeTruthy()
  })
})

describe('deciding in the panel', () => {
  const block = sampleWeeks.find(w => w.id === 'block')!
  const renderBlock = () => render(<WhatIfPanel events={block.events} slots={block.whatIf} />)
  const slotGroup = (name: RegExp) => screen.getByRole('group', { name })
  const press = (group: HTMLElement, label: string) =>
    fireEvent.click(within(group).getByRole('button', { name: label }))

  it('records a decision, shows it, and lets the person change or forget it', () => {
    renderBlock()
    expect(screen.getByText(/None yet/)).toBeTruthy()
    press(slotGroup(/Your decision for Friday 10:00–10:30/), 'Decline')
    const list = screen.getByText('Your decisions').parentElement!
    expect(within(list).getByText('Declined')).toBeTruthy()
    // a clean slot offers no exception
    expect(
      within(slotGroup(/Friday 10:00–10:30/)).queryByRole('button', { name: 'Accept anyway' }),
    ).toBeNull()
    press(slotGroup(/Friday 10:00–10:30/), 'Accept')
    expect(within(list).getByText('Accepted')).toBeTruthy()
    expect(within(list).getByText(/changed from declined/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Forget Friday 10:00/ }))
    expect(screen.getByText(/None yet/)).toBeTruthy()
  })

  it('keeps the decision when the page re-runs the engine for another week', () => {
    renderBlock()
    press(slotGroup(/Your decision for Wednesday 11:00–11:30/), 'Accept anyway')
    analyzeFresh(block.events) // the rest of the page swaps the engine's store for its own runs
    fireEvent.change(screen.getByLabelText('End of time 2'), { target: { value: '10:45' } })
    expect(screen.getByText('Exception')).toBeTruthy()
  })

  it('asks whether the rule still holds after three exceptions, and a relax answer moves the rule', () => {
    renderBlock()
    // three different times that each split Wednesday's only two-hour stretch
    const times: Array<[string, string]> = [
      ['10:00', '10:05'],
      ['10:10', '10:15'],
      ['10:20', '10:25'],
    ]
    for (const [i, [start, end]] of times.entries()) {
      fireEvent.change(screen.getByLabelText(`Day for time ${i + 1}`), { target: { value: '2026-06-03' } })
      fireEvent.change(screen.getByLabelText(`Start of time ${i + 1}`), { target: { value: start } })
      fireEvent.change(screen.getByLabelText(`End of time ${i + 1}`), { target: { value: end } })
    }
    expect(screen.queryByText('Does this rule still hold?')).toBeNull()
    for (const [start, end] of times) {
      const group = screen.getByRole('group', {
        name: new RegExp(`Your decision for Wednesday ${start}–${end}`),
      })
      press(group, 'Accept anyway')
    }
    const card = screen.getByRole('group', { name: 'Does this rule still hold?' })
    expect(card.textContent).toContain('3 exceptions')
    expect(card.textContent).toContain('keep a free stretch of at least 2h')
    expect(card.textContent).toContain('Lyra suggests 1h 30m, the least you accepted.')
    fireEvent.click(within(card).getByRole('button', { name: 'Relax it' }))
    expect(screen.queryByRole('group', { name: 'Does this rule still hold?' })).toBeNull()
    expect((screen.getByDisplayValue('90 min') as HTMLSelectElement).tagName).toBe('SELECT')
    expect(screen.getByLabelText('Rules changed').textContent).toContain(
      'Free stretch: 2h → 1h 30m (your answer)',
    )
  })

  it('keep leaves the rule as it was and stops the question', () => {
    renderBlock()
    const times: Array<[string, string]> = [
      ['10:00', '10:05'],
      ['10:10', '10:15'],
      ['10:20', '10:25'],
    ]
    for (const [i, [start, end]] of times.entries()) {
      fireEvent.change(screen.getByLabelText(`Day for time ${i + 1}`), { target: { value: '2026-06-03' } })
      fireEvent.change(screen.getByLabelText(`Start of time ${i + 1}`), { target: { value: start } })
      fireEvent.change(screen.getByLabelText(`End of time ${i + 1}`), { target: { value: end } })
    }
    for (const [start, end] of times) {
      press(
        screen.getByRole('group', { name: new RegExp(`Your decision for Wednesday ${start}–${end}`) }),
        'Accept anyway',
      )
    }
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Does this rule still hold?' })).getByRole('button', {
        name: 'Keep it',
      }),
    )
    expect(screen.queryByRole('group', { name: 'Does this rule still hold?' })).toBeNull()
    expect(screen.queryByLabelText('Rules changed')).toBeNull()
    expect((screen.getByDisplayValue('120 min') as HTMLSelectElement).tagName).toBe('SELECT')
  })
})
