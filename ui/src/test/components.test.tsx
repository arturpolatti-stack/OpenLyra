import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { RuleId } from '@engine/rulesEngine'
import { FixAction, fixReducer, InsightCard, SeverityTag } from '../components'
import { accentFamily } from '../lib/accent'
import { isQuietWeek } from '../lib/quiet'
import { analyzeFresh } from '../playground/analyze'
import { sampleWeeks } from '../playground/weeks'

const week = (id: string) => analyzeFresh(sampleWeeks.find(w => w.id === id)!.events)

describe('accent families', () => {
  it('gives every engine rule a family', () => {
    const rules: RuleId[] = [
      'overcommitment', 'fragmentation', 'insufficient_recovery', 'impossible_transition',
      'meeting_saturation', 'late_day_spill', 'stacked_stakes', 'false_slack',
      'protected_work_collapse', 'deceptive_safety', 'bad_week_shape',
    ]
    for (const r of rules) expect(['structure', 'load', 'drift']).toContain(accentFamily(r))
  })
})

describe('SeverityTag', () => {
  it('leads with the weekday and tells screen readers the severity', () => {
    render(<SeverityTag ruleId="meeting_saturation" severity="critical" date="2026-06-01" />)
    expect(screen.getByText(/MONDAY · MEETING SATURATION/)).toBeTruthy()
    expect(screen.getByText('Critical:', { exact: false })).toBeTruthy()
  })
})

describe('fixReducer', () => {
  it('only reaches applied through a confirmation', () => {
    expect(fixReducer('idle', 'confirm')).toBe('idle')
    expect(fixReducer('idle', 'review')).toBe('confirming')
    expect(fixReducer('confirming', 'confirm')).toBe('applied')
    expect(fixReducer('confirming', 'cancel')).toBe('idle')
  })

  it('lets an applied fix be undone until it settles', () => {
    expect(fixReducer('applied', 'undo')).toBe('idle')
    expect(fixReducer('applied', 'expire')).toBe('settled')
    expect(fixReducer('settled', 'undo')).toBe('settled')
  })
})

describe('FixAction', () => {
  it('reviews, confirms, moves focus to undo and settles after the window', async () => {
    const onApply = vi.fn()
    render(<FixAction fix="Move the review to 11:00." onApply={onApply} undoWindowMs={80} />)

    fireEvent.click(screen.getByRole('button', { name: 'Review fix' }))
    const confirm = await screen.findByRole('button', { name: 'Confirm change' })
    await waitFor(() => expect(document.activeElement).toBe(confirm))

    fireEvent.click(confirm)
    expect(onApply).toHaveBeenCalledOnce()
    const undo = await screen.findByRole('button', { name: 'Undo' })
    await waitFor(() => expect(document.activeElement).toBe(undo))
    expect(screen.getByText(/You can undo it/)).toBeTruthy()

    expect(await screen.findByText('Change kept.')).toBeTruthy()
  })

  it('undo returns to the start and calls onUndo', async () => {
    const onUndo = vi.fn()
    render(<FixAction fix="Decline the invite." initialPhase="applied" onUndo={onUndo} />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledOnce()
    expect(await screen.findByRole('button', { name: 'Review fix' })).toBeTruthy()
  })
})

describe('InsightCard with the real engine', () => {
  it('renders the travel week as a load-family impossible transition', () => {
    const analysis = week('travel')
    const day = analysis.days.find(d => d.date === analysis.insight.affectedDate)
    render(<InsightCard insight={analysis.insight} day={day} />)

    const card = screen.getByRole('article')
    expect(card.getAttribute('data-family')).toBe('load')
    expect(screen.getByRole('heading', { name: analysis.insight.headline })).toBeTruthy()
    expect(screen.getByText(/IMPOSSIBLE TRANSITION/)).toBeTruthy()
    expect(screen.getAllByText(/part of this insight/).length).toBeGreaterThan(0)
  })

  it('flags a pending invite judgment', () => {
    const analysis = week('invite')
    render(<InsightCard insight={analysis.insight} />)
    expect(screen.getByText(/invite you have not accepted/)).toBeTruthy()
  })
})

describe('quiet week', () => {
  it('is quiet only when nothing survives triage', () => {
    expect(isQuietWeek(week('quiet'))).toBe(true)
    expect(isQuietWeek(week('wall'))).toBe(false)
  })
})
