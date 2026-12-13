import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FixAction, fixReducer, InsightCard, QuietState, RuleEyebrow } from '../components'
import { RULES, ruleChip, ruleLabel, severityTone } from '../lib/rules'
import { isQuietWeek } from '../lib/quiet'
import { analyzeCalibrated, analyzeFresh } from '../playground/analyze'
import { feedbackMessage } from '../playground/App'
import { sampleWeeks } from '../playground/weeks'

const week = (id: string) => analyzeFresh(sampleWeeks.find(w => w.id === id)!.events)

describe('rules', () => {
  it('labels all 11 engine rules and gives each a chip', () => {
    expect(RULES).toHaveLength(11)
    for (const r of RULES) {
      expect(ruleLabel(r)).toBeTruthy()
      expect(ruleChip(r)).toBeTruthy()
    }
  })

  it('keeps err for failures: severities map to warn and icy', () => {
    expect(severityTone('critical')).toBe('warn')
    expect(severityTone('warning')).toBe('icy')
  })
})

describe('RuleEyebrow', () => {
  it('leads with the weekday and tells screen readers the severity', () => {
    render(<RuleEyebrow ruleId="meeting_saturation" severity="critical" date="2026-06-01" />)
    expect(screen.getByText(/Monday · Meeting saturation/)).toBeTruthy()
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
    expect(fixReducer('applied', 'undo')).toBe('reverted')
    expect(fixReducer('applied', 'expire')).toBe('settled')
    expect(fixReducer('settled', 'undo')).toBe('settled')
    expect(fixReducer('reverted', 'review')).toBe('confirming')
  })
})

describe('FixAction', () => {
  it('reviews, confirms, moves focus to undo and settles after the window', async () => {
    const onApply = vi.fn()
    render(<FixAction fix="Move the review to 11:00." onApply={onApply} undoWindowMs={80} />)

    fireEvent.click(screen.getByRole('button', { name: 'Apply this fix' }))
    const confirm = await screen.findByRole('button', { name: 'Confirm fix' })
    await waitFor(() => expect(document.activeElement).toBe(confirm))

    fireEvent.click(confirm)
    expect(onApply).toHaveBeenCalledOnce()
    const undo = await screen.findByRole('button', { name: 'Undo' })
    await waitFor(() => expect(document.activeElement).toBe(undo))
    expect(screen.getByText(/You can undo it/)).toBeTruthy()

    expect(await screen.findByText('Fix kept.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull())
  })

  it('undo reverts, calls onUndo and offers the fix again', async () => {
    const onUndo = vi.fn()
    render(<FixAction fix="Decline the invite." initialPhase="applied" onUndo={onUndo} />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledOnce()
    expect(await screen.findByText('Back as it was.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose this fix again' })).toBeTruthy()
  })
})

describe('InsightCard with the real engine', () => {
  it('renders the travel week as an impossible transition with a bridge', () => {
    const analysis = week('travel')
    const day = analysis.days.find(d => d.date === analysis.insight.affectedDate)
    render(<InsightCard insight={analysis.insight} day={day} silentRules={8} />)

    expect(screen.getByRole('heading', { name: analysis.insight.headline })).toBeTruthy()
    expect(screen.getByText(/Impossible transition/)).toBeTruthy()
    expect(screen.getByText('Too tight')).toBeTruthy()
    expect(screen.getByText('5 min gap')).toBeTruthy()
    expect(screen.getByText(/8 rules silent/)).toBeTruthy()
  })

  it('flags a pending invite judgment', () => {
    render(<InsightCard insight={week('invite').insight} />)
    expect(screen.getByText(/invite you have not accepted/)).toBeTruthy()
  })
})

describe('quiet week', () => {
  it('is quiet only when nothing survives triage', () => {
    expect(isQuietWeek(week('quiet'))).toBe(true)
    expect(isQuietWeek(week('wall'))).toBe(false)
  })

  it('ticks through the 11 checks', async () => {
    render(<QuietState />)
    fireEvent.click(screen.getByRole('button', { name: 'Show the 11 checks' }))
    await waitFor(() => expect(screen.getAllByText('passed')).toHaveLength(11), { timeout: 3000 })
  })
})

describe('calibration demo', () => {
  const spill = () => sampleWeeks.find(w => w.id === 'spill')!.events
  const wall = () => sampleWeeks.find(w => w.id === 'wall')!.events

  it('quiets a warning after three "not useful" answers, and only that rule', () => {
    const three = Array.from({ length: 3 }, () => ({
      ruleId: 'late_day_spill' as const,
      verdict: 'not_useful' as const,
    }))
    expect(analyzeCalibrated(spill(), []).analysis.insight.ruleId).toBe('late_day_spill')
    const after = analyzeCalibrated(spill(), three)
    expect(after.quieted).toEqual(['late_day_spill'])
    expect(after.analysis.insight.ruleId).not.toBe('late_day_spill')
  })

  it('never quiets a critical, however it is answered', () => {
    const answers = Array.from({ length: 5 }, () => ({
      ruleId: 'meeting_saturation' as const,
      verdict: 'not_useful' as const,
    }))
    expect(analyzeCalibrated(wall(), answers).analysis.insight.ruleId).toBe('meeting_saturation')
  })

  it('forgets everything when the answers are cleared', () => {
    const three = Array.from({ length: 3 }, () => ({
      ruleId: 'late_day_spill' as const,
      verdict: 'not_useful' as const,
    }))
    analyzeCalibrated(spill(), three)
    expect(analyzeCalibrated(spill(), []).quieted).toEqual([])
  })

  it('says what an answer did', () => {
    expect(feedbackMessage('late_day_spill', 'warning', 0)).toBeUndefined()
    expect(feedbackMessage('late_day_spill', 'warning', 1)).toMatch(/2 more/)
    expect(feedbackMessage('late_day_spill', 'warning', 3)).toMatch(/stay quiet/)
    expect(feedbackMessage('meeting_saturation', 'critical', 2)).toMatch(/critical/)
    expect(feedbackMessage('late_day_spill', 'warning', -1)).toMatch(/not quiet/)
  })

  it('InsightCard asks only when given a handler, and reports the answer', () => {
    const a = week('spill')
    const onFeedback = vi.fn()
    const { rerender } = render(<InsightCard insight={a.insight} />)
    expect(screen.queryByText('Not useful')).toBeNull()
    rerender(<InsightCard insight={a.insight} onFeedback={onFeedback} feedbackNote="Noted." />)
    fireEvent.click(screen.getByText('Not useful'))
    expect(onFeedback).toHaveBeenCalledWith('not_useful')
    expect(screen.getByText('Noted.')).toBeTruthy()
  })
})
