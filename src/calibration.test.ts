// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest'
import { saveCorrection, resetCorrections, loadCorrections } from './corrections'
import { classifyEvent } from './eventInference'
import { loadLearnedWords, learnedClassFor, titleWords } from './learnedWords'
import {
  recordInsightFeedback,
  getQuietedRules,
  resetCalibration,
  CALIBRATION_WINDOW_DAYS,
  QUIET_AFTER,
} from './calibration'
import { analyzeWeek } from './rulesEngine'
import { setStorage, createMemoryStorage } from './storage'
import { toEvents } from './eval/evaluateWeeks'
import { WEEKS } from './eval/weeks'
import type { CalendarEvent } from './types'

const ev = (id: string, title: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title,
  date: '2026-05-19',
  startTime: '09:00',
  endTime: '10:00',
  location: null,
  attendees: [],
  ...over,
})

beforeEach(() => setStorage(createMemoryStorage()))

describe('learned words', () => {
  it('ignores short words, stopwords and duplicates', () => {
    expect(titleWords('Call with the Padel padel crew')).toEqual(['padel', 'crew'])
  })

  it('needs two distinct corrected titles before a word counts', () => {
    saveCorrection('a', 'Padel with Ana', 'social')
    expect(loadLearnedWords().has('padel')).toBe(false)
    saveCorrection('b', 'Padel quinta', 'social')
    expect(loadLearnedWords().get('padel')).toEqual({ class: 'social', support: 2 })
  })

  it('does not count the same title twice', () => {
    saveCorrection('a', 'Padel night', 'social')
    saveCorrection('b', 'padel night', 'social')
    expect(loadLearnedWords().has('padel')).toBe(false)
  })

  it('drops a word whose titles disagree', () => {
    saveCorrection('a', 'Roadmap offsite', 'social')
    saveCorrection('b', 'Roadmap review', 'collaborative')
    expect(loadLearnedWords().has('roadmap')).toBe(false)
  })

  it('classifies an unseen title by the taught word', () => {
    saveCorrection('a', 'Padel with Ana', 'social')
    saveCorrection('b', 'Padel quinta', 'social')
    const nature = classifyEvent(ev('z', 'Padel Friday evening'))
    expect(nature?.class).toBe('social')
    expect(nature?.confidence).toBe('high')
    expect(nature?.assumption).toBe(false)
    expect(nature?.signals).toEqual(['user:learned:padel'])
  })

  it('does not overrule clear built-in evidence with only two titles', () => {
    saveCorrection('a', 'Standup padel', 'social')
    saveCorrection('b', 'Standup bowling', 'social')
    // "standup" is taught from two titles, but the built-in reading of "Interview" stays.
    expect(
      classifyEvent(ev('z', 'Interview panel', { attendees: ['a@x.com', 'b@x.com'] }))?.signals[0],
    ).not.toMatch(/^user:learned/)
  })

  it('overrules built-in evidence once three titles back the word', () => {
    for (const [i, t] of ['Sync lunch', 'Sync padel', 'Sync beers'].entries())
      saveCorrection(`e${i}`, t, 'social')
    expect(classifyEvent(ev('z', 'Sync'))?.class).toBe('social')
  })

  it('stays silent when taught words disagree', () => {
    saveCorrection('a', 'Padel one', 'social')
    saveCorrection('b', 'Padel two', 'social')
    saveCorrection('c', 'Roadmap one', 'deep-work')
    saveCorrection('d', 'Roadmap two', 'deep-work')
    expect(learnedClassFor('Padel roadmap', loadLearnedWords())).toBeNull()
  })

  it('survives a corrupt log', () => {
    createMemoryStorage()
    const s = createMemoryStorage()
    s.setItem('lyra_correction_log', '{not json')
    setStorage(s)
    expect(loadLearnedWords().size).toBe(0)
    s.setItem(
      'lyra_correction_log',
      JSON.stringify([null, 3, { title: 5, correction: 'social' }, { title: 'x', correction: 'bogus' }]),
    )
    expect(loadLearnedWords().size).toBe(0)
  })
})

describe('resetCorrections', () => {
  it('forgets exact corrections and learned words', () => {
    saveCorrection('a', 'Padel with Ana', 'social')
    saveCorrection('b', 'Padel quinta', 'social')
    expect(loadLearnedWords().size).toBeGreaterThan(0)
    resetCorrections()
    expect(loadCorrections().size).toBe(0)
    expect(loadLearnedWords().size).toBe(0)
    expect(classifyEvent(ev('a', 'Padel with Ana'))?.signals ?? []).not.toContain('user:correction')
  })
})

describe('insight feedback calibration', () => {
  const NOW = Date.UTC(2026, 4, 19)
  const DAY = 86_400_000

  it('quiets a rule only after the lead reaches the threshold', () => {
    for (let i = 0; i < QUIET_AFTER - 1; i++) recordInsightFeedback('fragmentation', 'not_useful', NOW)
    expect(getQuietedRules(NOW).has('fragmentation')).toBe(false)
    recordInsightFeedback('fragmentation', 'not_useful', NOW)
    expect(getQuietedRules(NOW).has('fragmentation')).toBe(true)
  })

  it('lets "useful" answers pull a rule back', () => {
    for (let i = 0; i < QUIET_AFTER; i++) recordInsightFeedback('fragmentation', 'not_useful', NOW)
    recordInsightFeedback('fragmentation', 'useful', NOW)
    expect(getQuietedRules(NOW).has('fragmentation')).toBe(false)
  })

  it('forgets answers older than the window', () => {
    for (let i = 0; i < QUIET_AFTER; i++) recordInsightFeedback('fragmentation', 'not_useful', NOW)
    expect(getQuietedRules(NOW + (CALIBRATION_WINDOW_DAYS + 1) * DAY).size).toBe(0)
  })

  it('ignores unknown rules and verdicts, and survives a corrupt store', () => {
    // @ts-expect-error deliberately wrong input from an untyped host
    recordInsightFeedback('made_up', 'not_useful', NOW)
    // @ts-expect-error deliberately wrong input from an untyped host
    recordInsightFeedback('fragmentation', 'maybe', NOW)
    expect(getQuietedRules(NOW).size).toBe(0)
    const s = createMemoryStorage()
    s.setItem('lyra_insight_feedback', '{oops')
    setStorage(s)
    expect(getQuietedRules(NOW).size).toBe(0)
  })

  it('resetCalibration restores the defaults', () => {
    for (let i = 0; i < QUIET_AFTER; i++) recordInsightFeedback('fragmentation', 'not_useful')
    resetCalibration()
    expect(getQuietedRules().size).toBe(0)
  })
})

describe('calibration inside the engine', () => {
  const warningWeek = () => {
    for (const week of WEEKS) {
      const { insight } = analyzeWeek(toEvents(week))
      if (!insight.isAllClear && insight.severity === 'warning') return { week, insight }
    }
    throw new Error('no warning week in batch 1')
  }
  const criticalWeek = () => {
    for (const week of WEEKS) {
      const { insight } = analyzeWeek(toEvents(week))
      if (!insight.isAllClear && insight.severity === 'critical') return { week, insight }
    }
    throw new Error('no critical week in batch 1')
  }

  it('goes quiet on a rule the person keeps dismissing', () => {
    const { week, insight } = warningWeek()
    for (let i = 0; i < QUIET_AFTER; i++) recordInsightFeedback(insight.ruleId, 'not_useful')
    const after = analyzeWeek(toEvents(week)).insight
    expect(
      after.isAllClear === true || after.ruleId !== insight.ruleId || after.severity === 'critical',
    ).toBe(true)
  })

  it('never quiets a critical', () => {
    const { week, insight } = criticalWeek()
    for (let i = 0; i < QUIET_AFTER + 5; i++) recordInsightFeedback(insight.ruleId, 'not_useful')
    const after = analyzeWeek(toEvents(week)).insight
    expect(after.isAllClear).not.toBe(true)
    expect(after.severity).toBe('critical')
  })

  it('changes nothing without feedback', () => {
    for (const week of WEEKS) {
      const a = analyzeWeek(toEvents(week)).insight
      const b = analyzeWeek(toEvents(week)).insight
      expect(b).toEqual(a)
    }
  })
})
