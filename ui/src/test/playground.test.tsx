import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from '../playground/App'

const phone = () => within(document.getElementById('stage')!)
const following = () => screen.getByText(/^Following/).textContent

describe('Playground', () => {
  it('says what each week fires before it is picked', () => {
    render(<App />)
    const weeks = screen.getByRole('group', { name: 'Pick a week' })
    expect(within(weeks).getAllByRole('radio')).toHaveLength(10)
    expect(
      within(weeks).getByRole('radio', { name: /A full week\s*No time to get there · Thu/ }),
    ).toBeTruthy()
    expect(within(weeks).getByRole('radio', { name: /Quiet week\s*Nothing fires/ })).toBeTruthy()
  })

  it('follows the phone: the panel changes with the tab and the screen opened from it', () => {
    render(<App />)
    expect(following()).toBe('Following Today on the phone.')
    expect(screen.getByRole('heading', { name: 'What the engine returned' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Lyra isn’t sure about 2 titles/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'An assistant asks' })).toBeNull()

    fireEvent.click(phone().getByRole('button', { name: 'Week' }))
    expect(following()).toBe('Following Week on the phone.')
    expect(screen.getByRole('heading', { name: 'What each row reads' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Open Earlier weeks' }))
    expect(following()).toBe('Following Earlier weeks on the phone.')
    expect(phone().getByRole('button', { name: 'Back to Week' })).toBeTruthy()

    fireEvent.click(phone().getByRole('button', { name: 'Availability' }))
    expect(following()).toBe('Following Availability on the phone.')
    expect(screen.getByRole('heading', { name: 'How Lyra picked these times' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'An assistant asks' })).toBeTruthy()
  })

  it('keeps the tab when another week is picked', () => {
    render(<App />)
    fireEvent.click(phone().getByRole('button', { name: 'Availability' }))
    fireEvent.click(screen.getByRole('radio', { name: /One good block/ }))
    expect(following()).toBe('Following Availability on the phone.')
  })

  it('says when a week is quiet because the answers quieted its warning', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('radio', { name: /Late-night spill/ }))
    for (let i = 0; i < 3; i++) fireEvent.click(phone().getByRole('button', { name: 'Not useful' }))
    expect(
      screen.getByRole('radio', { name: /Late-night spill\s*You quieted work spilling into the evening/ }),
    ).toBeTruthy()
    expect(screen.getByText(/still fires this week/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Forget these answers' }))
    expect(
      screen.getByRole('radio', { name: /Late-night spill\s*Work spilling into the evening · Mon/ }),
    ).toBeTruthy()
  })
})
