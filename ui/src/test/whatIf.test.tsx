import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SlotComparison } from '../components'
import { WhatIfPanel } from '../playground/WhatIfPanel'
import { compareFresh } from '../playground/analyze'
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
    expect(screen.getByText('What if the meeting goes here?')).toBeTruthy()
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
