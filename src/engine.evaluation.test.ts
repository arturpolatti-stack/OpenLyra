/**
 * Golden evaluation weeks for the LYRA engine.
 *
 * These are not exhaustive unit tests. They are product-level fixtures that
 * protect the thesis: for a recognisable user-week, LYRA should surface the
 * highest-trust scheduling truth and avoid known distracting rule families.
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { analyzeWeek } from './rulesEngine'
import type { CalendarEvent, Confidence, RuleId, Severity, WeekAnalysis } from './rulesEngine'

const MON = '2026-06-01'

const confidenceRank: Record<Confidence, number> = {
  low: 1,
  medium: 2,
  high: 3,
}

let idSeq = 0

beforeEach(() => {
  idSeq = 0
  try { localStorage.clear() } catch { /* no-op */ }
})

function ev(
  date: string,
  startTime: string,
  endTime: string,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id: `golden-${++idSeq}`,
    title: 'Work session',
    date,
    startTime,
    endTime,
    location: null,
    attendees: [],
    isAllDay: false,
    ...overrides,
  }
}

function meeting(
  date: string,
  startTime: string,
  endTime: string,
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  return ev(date, startTime, endTime, {
    title: 'Strategy sync',
    attendees: ['a@co.com', 'b@co.com'],
    ...overrides,
  })
}

function allRuleIds(result: WeekAnalysis): RuleId[] {
  return [
    ...result.days.flatMap(day => day.flags.map(flag => flag.ruleId)),
    ...result.flags.map(flag => flag.ruleId),
  ]
}

type GoldenWeek = {
  name: string
  events: CalendarEvent[]
  expectedRuleId: RuleId
  expectedSeverity: Severity
  forbiddenRuleIds: RuleId[]
  minConfidence: Confidence
}

const goldenWeeks: GoldenWeek[] = [
  {
    name: 'founder meeting wall',
    events: [
      meeting(MON, '08:00', '10:30'),
      meeting(MON, '11:30', '14:00'),
      meeting(MON, '15:00', '17:00'),
    ],
    expectedRuleId: 'meeting_saturation',
    expectedSeverity: 'critical',
    forbiddenRuleIds: ['deceptive_safety', 'impossible_transition', 'protected_work_collapse'],
    minConfidence: 'high',
  },
  {
    name: 'designer focus block after meetings',
    events: [
      meeting(MON, '08:00', '12:00'),
      ev(MON, '12:00', '14:00', { title: 'Focus block' }),
    ],
    expectedRuleId: 'protected_work_collapse',
    expectedSeverity: 'critical',
    forbiddenRuleIds: ['meeting_saturation'],
    minConfidence: 'low',
  },
  {
    name: 'fragmented IC',
    events: [
      meeting(MON, '09:00', '09:25', { title: 'Sync 1' }),
      meeting(MON, '10:00', '10:25', { title: 'Sync 2' }),
      meeting(MON, '11:00', '11:25', { title: 'Sync 3' }),
      meeting(MON, '12:00', '12:25', { title: 'Sync 4' }),
      meeting(MON, '13:00', '13:25', { title: 'Sync 5' }),
      meeting(MON, '14:00', '14:25', { title: 'Sync 6' }),
      meeting(MON, '15:00', '15:25', { title: 'Sync 7' }),
    ],
    expectedRuleId: 'fragmentation',
    expectedSeverity: 'critical',
    forbiddenRuleIds: ['meeting_saturation', 'protected_work_collapse'],
    minConfidence: 'medium',
  },
  {
    name: 'deceptively calm maker day',
    events: [
      meeting(MON, '09:00', '10:00'),
      ev(MON, '10:05', '12:05', { title: 'Focus block' }),
    ],
    expectedRuleId: 'deceptive_safety',
    expectedSeverity: 'critical',
    forbiddenRuleIds: ['meeting_saturation'],
    minConfidence: 'low',
  },
  {
    name: 'travel transition',
    events: [
      meeting(MON, '09:00', '10:00', { title: 'Client review', location: 'Pinheiros' }),
      meeting(MON, '10:05', '11:00', { title: 'Partner review', location: 'Itaim' }),
    ],
    expectedRuleId: 'impossible_transition',
    expectedSeverity: 'critical',
    forbiddenRuleIds: ['meeting_saturation', 'protected_work_collapse'],
    minConfidence: 'high',
  },
  {
    name: 'parent late-night spill',
    events: [
      ev(MON, '09:00', '12:00', { title: 'Admin work' }),
      ev(MON, '13:00', '16:30', { title: 'Project work' }),
      ev(MON, '20:45', '21:00', { title: 'Admin catch-up' }),
    ],
    expectedRuleId: 'late_day_spill',
    expectedSeverity: 'warning',
    forbiddenRuleIds: ['overcommitment', 'meeting_saturation'],
    minConfidence: 'high',
  },
]

describe('engine golden evaluation weeks', () => {
  for (const fixture of goldenWeeks) {
    it(`surfaces the expected insight for ${fixture.name}`, () => {
      const result = analyzeWeek(fixture.events)
      const firedRuleIds = allRuleIds(result)

      expect(result.insight.ruleId).toBe(fixture.expectedRuleId)
      expect(result.insight.severity).toBe(fixture.expectedSeverity)
      expect(confidenceRank[result.insight.confidence]).toBeGreaterThanOrEqual(
        confidenceRank[fixture.minConfidence],
      )
      expect(result.insight.evidence.length).toBeGreaterThan(0)

      for (const forbiddenRuleId of fixture.forbiddenRuleIds) {
        expect(firedRuleIds).not.toContain(forbiddenRuleId)
      }
    })
  }
})

// ─── Pending invite judgment ──────────────────────────────────────────────────

describe('pending invite golden weeks', () => {
  it('pending invite breaks a clean week → pending-invite judgment delivered', () => {
    const confirmedMeeting = meeting(MON, '09:00', '10:00', {
      title: 'Client review',
      location: 'Pinheiros',
    })
    const pendingInvite = meeting(MON, '10:05', '11:00', {
      title: 'Board pitch',
      location: 'Itaim',
      isPending: true,
      selfResponseStatus: 'needsAction',
      isOptional: true,
    })
    const tuesdayFiller = meeting('2026-06-02', '10:00', '11:00', { title: 'Weekly sync' })

    const result = analyzeWeek([confirmedMeeting, pendingInvite, tuesdayFiller])

    expect(result.insight.isPendingInviteJudgment).toBe(true)
    expect(result.insight.pendingEventId).toBe(pendingInvite.id)
    expect(result.insight.severity).toBe('critical')
    expect(result.insight.confidence).toBe('high')
    expect(result.insight.evidence.join(' ')).toContain('Board pitch')
    expect(result.insight.evidence.join(' ')).toContain('invite not yet accepted')
    // Self-attendee is optional → the fix must recommend declining
    expect(result.insight.fix).toMatch(/decline/i)
    // Baseline days reflect the committed week only — nothing critical there
    expect(result.days.flatMap(d => d.flags).every(f => f.severity !== 'critical')).toBe(true)
    expect(allRuleIds(result)).not.toContain('impossible_transition')
  })

  it('pending invite on an already-broken day → baseline insight is delivered', () => {
    const lateDinner = ev(MON, '19:00', '21:30', { title: 'Client dinner' })
    const morning = meeting(MON, '09:00', '10:00', { title: 'Weekly sync' })
    const pendingInvite = meeting(MON, '10:05', '11:00', {
      title: 'Extra strategy session',
      location: 'Itaim',
      isPending: true,
      selfResponseStatus: 'needsAction',
    })

    const result = analyzeWeek([morning, lateDinner, pendingInvite])

    // The day is already broken without the invite — that is the higher truth.
    expect(result.insight.severity).toBe('critical')
    expect(result.insight.isPendingInviteJudgment).toBeFalsy()
    expect(result.insight.ruleId).toBe('late_day_spill')
  })
})
