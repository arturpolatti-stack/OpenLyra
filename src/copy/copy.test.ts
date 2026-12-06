import { describe, it, expect } from 'vitest'
import { analyzeWeek, EN_COPY, type CalendarEvent, type Copy } from '../rulesEngine'
import { THRESHOLDS } from '../thresholds'

const ev = (id: string, start: string, end: string, o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title: 'Sync',
  date: '2026-05-19',
  startTime: start,
  endTime: end,
  location: null,
  attendees: ['a@x.com', 'b@x.com'],
  ...o,
})

// A day with 7h+ of back-to-back meetings
const heavyDay = [
  ev('1', '08:00', '10:00'),
  ev('2', '10:00', '12:00'),
  ev('3', '13:00', '15:00'),
  ev('4', '15:00', '17:00'),
  ev('5', '17:00', '18:00'),
]

describe('copy catalog', () => {
  it('uses the English catalog by default', () => {
    const { insight } = analyzeWeek(heavyDay)
    expect(insight.headline).toContain('Tuesday')
  })

  it('lets the host replace the wording without touching the rules', () => {
    const pt: Copy = {
      ...EN_COPY,
      dayLabel: () => 'Terça',
      headlines: { ...EN_COPY.headlines, meeting_saturation: day => `${day} é só reunião.` },
    }
    const en = analyzeWeek(heavyDay)
    const translated = analyzeWeek(heavyDay, { copy: pt })
    expect(translated.insight.ruleId).toBe(en.insight.ruleId)
    expect(translated.insight.severity).toBe(en.insight.severity)
    expect(translated.insight.headline).toMatch(/^Terça|é só reunião/)
  })
})

describe('thresholds', () => {
  it('keeps evidence text in sync with the configured thresholds', () => {
    const { days } = analyzeWeek(heavyDay)
    const evidence = days[0].flags.flatMap(f => f.evidence).join('\n')
    expect(evidence).toContain(`>${THRESHOLDS.meetingSaturation.criticalMin / 60}h meetings`)
  })
})
