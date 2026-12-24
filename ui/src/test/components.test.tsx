import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  DateLine,
  FixAction,
  InsightCard,
  InsightHistory,
  QuietState,
  TabBar,
  TrustLevels,
  WeekOverview,
  fixReducer,
  historyTitle,
  type HistoryEntry,
} from '../components'
import { RULES, ruleLabel, ruleReason } from '../lib/rules'
import { isQuietWeek } from '../lib/quiet'
import { analyzeCalibrated, analyzeFresh } from '../playground/analyze'
import { feedbackMessage } from '../playground/Learned'
import { sampleWeeks } from '../playground/weeks'

const week = (id: string) => analyzeFresh(sampleWeeks.find(w => w.id === id)!.events)

describe('rules', () => {
  it('names all 11 engine checks in plain words, with a short reason for each', () => {
    expect(RULES).toHaveLength(11)
    for (const r of RULES) {
      expect(ruleLabel(r)).toBeTruthy()
      expect(ruleLabel(r)).not.toMatch(/_/)
      expect(ruleReason(r)).toBeTruthy()
    }
    expect(new Set(RULES.map(ruleLabel)).size).toBe(11)
  })
})

describe('DateLine', () => {
  it('leads with the date in sentence case and tells screen readers the severity', () => {
    render(<DateLine date="2026-06-18" severity="critical" ruleId="impossible_transition" />)
    expect(screen.getByText(/Thursday, 18 June · No time to get there/)).toBeTruthy()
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
  it('reviews, confirms, reads back, moves focus to undo and settles after the window', async () => {
    const onApply = vi.fn()
    render(
      <FixAction
        fix="Move the review to 09:45."
        details={[['Event', 'Quarterly review']]}
        calendar="Google Calendar"
        onApply={onApply}
        undoWindowMs={80}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Review change' }))
    const confirm = await screen.findByRole('button', { name: 'Confirm change' })
    await waitFor(() => expect(document.activeElement).toBe(confirm))
    expect(screen.getByText('One change to your calendar')).toBeTruthy()
    expect(screen.getByText('Quarterly review')).toBeTruthy()

    fireEvent.click(confirm)
    expect(onApply).toHaveBeenCalledOnce()
    const undo = await screen.findByRole('button', { name: 'Undo' })
    await waitFor(() => expect(document.activeElement).toBe(undo))
    expect(screen.getByText('Checked in Google Calendar')).toBeTruthy()

    expect(await screen.findByText(/You can see what changed in your history/)).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull())
  })

  it('undo reverts, calls onUndo and offers the review again', async () => {
    const onUndo = vi.fn()
    render(<FixAction fix="Decline the invite." initialPhase="applied" onUndo={onUndo} />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledOnce()
    expect(await screen.findByText('Back as it was.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review the change again' })).toBeTruthy()
  })

  it('has no button that sweeps a highlight: the press is the feedback', () => {
    render(<FixAction fix="Decline the invite." />)
    expect(document.querySelector('.ly-btn__shine, .ly-btn::after')).toBeNull()
  })
})

describe('InsightCard with the real engine', () => {
  it('draws the travel day to scale, with the break and its note', () => {
    const analysis = week('travel')
    const day = analysis.days.find(d => d.date === analysis.insight.affectedDate)
    render(<InsightCard insight={analysis.insight} day={day} silentRules={8} />)

    expect(screen.getByRole('heading', { name: analysis.insight.headline })).toBeTruthy()
    expect(screen.getByText(/No time to get there/)).toBeTruthy()
    expect(screen.getAllByText('Too tight').length).toBeGreaterThan(0)
    expect(screen.getByText('Only 5 min between them.')).toBeTruthy()
    expect(document.querySelector('.ly-tl__rl')).not.toBeNull()
    expect(screen.getByText(/8 found nothing/)).toBeTruthy()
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

  it('ticks through the 11 checks, in plain words', async () => {
    render(<QuietState />)
    expect(screen.getByRole('heading', { name: 'Nothing needs you this week.' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show the 11 checks' }))
    expect(screen.getByText('Too many meetings')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('passed')).toHaveLength(11), { timeout: 3000 })
  })
})

describe('TabBar', () => {
  it('marks the current tab and reports a change, with no chat field anywhere', () => {
    const onChange = vi.fn()
    render(<TabBar value="today" onChange={onChange} />)
    const nav = screen.getByRole('navigation', { name: 'Lyra' })
    expect(within(nav).getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Today' }).getAttribute('aria-current')).toBe('page')
    fireEvent.click(screen.getByRole('button', { name: 'Week' }))
    expect(onChange).toHaveBeenCalledWith('week')
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(document.querySelector('input[type="text"], textarea')).toBeNull()
  })
})

describe('WeekOverview with the real engine', () => {
  it('counts the days that need you and names the check that fired', () => {
    const onOpenDay = vi.fn()
    render(<WeekOverview analysis={week('full')} today="2026-06-17" onOpenDay={onOpenDay} />)
    expect(screen.getByRole('heading', { name: 'One day needs you this week.' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByText('No time to get there')).toBeTruthy()
    expect(screen.getByText(/Today · Clear/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Thu 18/ }))
    expect(onOpenDay).toHaveBeenCalledWith('2026-06-18')
  })

  it('says nothing needs you when nothing fired', () => {
    render(<WeekOverview analysis={week('quiet')} />)
    expect(screen.getByRole('heading', { name: 'Nothing needs you this week.' })).toBeTruthy()
    expect(screen.getAllByText('Nothing booked').length).toBeGreaterThan(0)
  })
})

describe('TrustLevels', () => {
  it('keeps moving on its own locked until enough moves were accepted', () => {
    const onChange = vi.fn()
    const { rerender } = render(<TrustLevels value="tap" onChange={onChange} accepted={7} />)
    const own = screen.getByRole('radio', { name: /Move on its own/ }) as HTMLInputElement
    expect(own.disabled).toBe(true)
    expect(screen.getByRole('img', { name: '7 of 10' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Suggest only/ }))
    expect(onChange).toHaveBeenCalledWith('suggest')

    rerender(<TrustLevels value="tap" onChange={onChange} accepted={10} />)
    const unlocked = screen.getByRole('radio', { name: /Move on its own/ }) as HTMLInputElement
    expect(unlocked.disabled).toBe(false)
    fireEvent.click(unlocked)
    expect(onChange).toHaveBeenLastCalledWith('auto')
  })
})

describe('InsightHistory', () => {
  const entries: HistoryEntry[] = [
    {
      id: 'a',
      date: '2026-06-18',
      headline: 'Thursday breaks',
      action: 'Moved the review',
      outcome: 'acted',
    },
    {
      id: 'b',
      date: '2026-06-03',
      headline: 'An 11-hour day',
      action: 'You said it was fine',
      outcome: 'wrong',
    },
    { id: 'c', date: '2026-05-21', headline: 'A late call', action: 'Kept it', outcome: 'dismissed' },
  ]

  it('sums up the history in one sentence', () => {
    expect(historyTitle(entries)).toBe('3 insights since May. You acted on 1.')
    expect(historyTitle([])).toBe('No insights yet.')
  })

  it('groups by month, newest first, and filters by what you did', () => {
    render(<InsightHistory entries={entries} />)
    const months = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'))
    expect(months).toEqual(['June', 'May'])
    fireEvent.click(screen.getByRole('radio', { name: /Wrong/ }))
    expect(screen.getByText('An 11-hour day')).toBeTruthy()
    expect(screen.queryByText('Thursday breaks')).toBeNull()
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

describe('undo window', () => {
  it('stays open under reduced motion, which shrinks every animation', async () => {
    document.documentElement.style.setProperty('--ms', '0.001')
    try {
      render(<FixAction fix="Decline the invite." initialPhase="applied" undoWindowMs={300} />)
      await new Promise(r => setTimeout(r, 60))
      expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
    } finally {
      document.documentElement.style.removeProperty('--ms')
    }
  })
})
