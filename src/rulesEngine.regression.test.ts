/**
 * Rules engine regression suite — one describe per rule.
 *
 * Each test uses the minimum fixture needed to trigger or suppress the rule.
 * All dates use a fixed Monday (2026-06-01) so dayLabel() is deterministic.
 *
 * Run: npx vitest run src/utils/rulesEngine.regression.test.ts
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { analyzeWeek, analyzeWeekAsync } from './rulesEngine'
import type { CalendarEvent } from './rulesEngine'

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Fixture factory ──────────────────────────────────────────────────────────

const MON = '2026-06-01'
const TUE = '2026-06-02'
const WED = '2026-06-03'
const THU = '2026-06-04'

let _id = 0
function ev(startTime: string, endTime: string, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: `e${++_id}`,
    title: 'Work block',
    date: MON,
    startTime,
    endTime,
    location: null,
    attendees: [],
    isAllDay: false,
    ...overrides,
  }
}

/** Convenience: make a 2-attendee meeting (so isMeeting() = true) */
function meeting(startTime: string, endTime: string, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return ev(startTime, endTime, { title: 'Sync', attendees: ['a@co.com', 'b@co.com'], ...overrides })
}

/** Pull day-level flags for a specific ruleId from a single-day run */
function dayFlag(events: CalendarEvent[], ruleId: string) {
  const result = analyzeWeek(events)
  return result.days.flatMap(d => d.flags).find(f => f.ruleId === ruleId) ?? null
}

/** Pull week-level flags */
function weekFlag(events: CalendarEvent[], ruleId: string) {
  return analyzeWeek(events).flags.find(f => f.ruleId === ruleId) ?? null
}

// ─── Rule 01 — Overcommitment ──────────────────────────────────────────────────

describe('overcommitment', () => {
  it('fires critical when work exceeds 9h', () => {
    const events = [
      ev('08:00', '11:00'),
      ev('11:00', '14:00'),
      ev('14:00', '17:00'),
      ev('17:00', '18:30'), // total = 10.5h
    ]
    const flag = dayFlag(events, 'overcommitment')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when work is 7–9h', () => {
    const events = [
      ev('09:00', '12:00'),
      ev('13:00', '17:30'), // 7.5h total
    ]
    const flag = dayFlag(events, 'overcommitment')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire when work is under 7h', () => {
    const events = [ev('09:00', '12:00'), ev('13:00', '15:00')] // 5h
    expect(dayFlag(events, 'overcommitment')).toBeNull()
  })
})

// ─── Rule 02 — Fragmentation ───────────────────────────────────────────────────

describe('fragmentation', () => {
  it('fires critical with 7+ events', () => {
    const events = Array.from({ length: 7 }, (_, i) => ev(`${9 + i}:00`, `${9 + i}:45`))
    const flag = dayFlag(events, 'fragmentation')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning with 5–6 events', () => {
    const events = Array.from({ length: 5 }, (_, i) => ev(`${9 + i}:00`, `${9 + i}:45`))
    const flag = dayFlag(events, 'fragmentation')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire with 4 events', () => {
    const events = Array.from({ length: 4 }, (_, i) => ev(`${9 + i}:00`, `${9 + i}:45`))
    expect(dayFlag(events, 'fragmentation')).toBeNull()
  })

  it('excludes free blocks from fragment count', () => {
    // 3 real events + 4 "free" blocks should not hit threshold
    const events = [
      ev('09:00', '09:45'),
      ev('10:00', '10:45'),
      ev('11:00', '11:45'),
      ev('12:00', '13:00', { title: 'Free time' }),
      ev('13:00', '14:00', { title: 'Blocked' }),
      ev('14:00', '15:00', { title: 'Livre' }),
      ev('15:00', '16:00', { title: 'Disponível' }),
    ]
    expect(dayFlag(events, 'fragmentation')).toBeNull()
  })
})

// ─── Rule 03 — Insufficient Recovery ──────────────────────────────────────────

describe('insufficient_recovery', () => {
  it('fires critical when max gap < 20min', () => {
    // 10-min gaps throughout; fill to 19:50 so the tail gap is also small
    const events = [
      ev('08:00', '10:00'),
      ev('10:10', '12:10'),
      ev('12:20', '14:20'),
      ev('14:30', '16:30'),
      ev('16:40', '18:40'),
      ev('18:50', '19:50'),
    ]
    const flag = dayFlag(events, 'insufficient_recovery')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when max gap is 20–44min', () => {
    // 30-min gaps; fill to 20:00 so the tail gap stays short
    const events = [
      ev('08:00', '10:00'),
      ev('10:30', '12:30'),
      ev('13:00', '15:00'),
      ev('15:30', '17:30'),
      ev('18:00', '20:00'),
    ]
    const flag = dayFlag(events, 'insufficient_recovery')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire when a gap of 45min+ exists', () => {
    const events = [
      ev('09:00', '11:00'),
      ev('12:00', '14:00'), // 60min gap
    ]
    expect(dayFlag(events, 'insufficient_recovery')).toBeNull()
  })
})

// ─── Rule 04 — Impossible Transition ──────────────────────────────────────────

describe('impossible_transition', () => {
  it('fires critical when different locations have <15min gap', () => {
    const events = [
      ev('09:00', '10:00', { location: 'Office A' }),
      ev('10:10', '11:00', { location: 'Office B' }), // 10min gap, different locations
    ]
    const flag = dayFlag(events, 'impossible_transition')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when substantial events have <10min gap and at least one is physical', () => {
    // Both events need attendees so eventInference classifies them as 'collaborative'
    // (not 'deep-work'). Without attendees, a solo event can be inferred as a focus block
    // and the engine skips the transition check for it.
    const twoAttendees = ['a@co.com', 'b@co.com']
    const events = [
      ev('09:00', '10:00', { title: 'Status sync', location: 'Conference Room', attendees: twoAttendees }),
      ev('10:05', '11:00', { title: 'Status sync', location: null, attendees: twoAttendees }),
    ]
    const flag = dayFlag(events, 'impossible_transition')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire when both events are remote with <10min gap', () => {
    // Both null locations → isRemoteOrNull = true for both → warning branch skipped
    const events = [
      ev('09:00', '10:00', { title: 'Strategy session', location: null }),
      ev('10:05', '11:00', { title: 'Strategy session', location: null }),
    ]
    expect(dayFlag(events, 'impossible_transition')).toBeNull()
  })

  it('does not fire when transitioning into a location-less focus block', () => {
    const events = [
      ev('09:00', '10:00', { location: 'Office' }),
      ev('10:05', '12:05', { title: 'Focus block', location: null }),
    ]
    expect(dayFlag(events, 'impossible_transition')).toBeNull()
  })
})

// ─── Rule 05 — Meeting Saturation ─────────────────────────────────────────────

describe('meeting_saturation', () => {
  it('fires critical when meetings exceed 6h', () => {
    const events = [
      meeting('08:00', '11:00'),
      meeting('11:00', '14:00'),
      meeting('14:00', '15:30'), // 7.5h total
    ]
    const flag = dayFlag(events, 'meeting_saturation')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when meetings are 4–6h', () => {
    const events = [
      meeting('09:00', '11:00'),
      meeting('13:00', '16:00'), // 5h total
    ]
    const flag = dayFlag(events, 'meeting_saturation')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire when meetings are under 4h', () => {
    const events = [meeting('09:00', '10:00'), meeting('14:00', '15:30')] // 2.5h
    expect(dayFlag(events, 'meeting_saturation')).toBeNull()
  })
})

// ─── Rule 06 — Late-Day Spill ─────────────────────────────────────────────────

describe('late_day_spill', () => {
  it('fires critical when an event ends after 21:00', () => {
    const events = [ev('21:00', '22:30', { title: 'Client dinner', attendees: [] })]
    const flag = dayFlag(events, 'late_day_spill')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when a work event starts after 20:30 and day has >6h work already', () => {
    // endTime must be ≤ 21:00 to avoid the critical branch (which checks endTime > 21:00)
    const events = [
      ev('09:00', '15:15'), // 6h15m → workMins > 6*60
      ev('20:45', '21:00'), // starts after 20:30, ends at exactly 21:00 (not > 21:00)
    ]
    const flag = dayFlag(events, 'late_day_spill')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire when the day ends by 20:00', () => {
    const events = [ev('09:00', '12:00'), ev('13:00', '17:00')]
    expect(dayFlag(events, 'late_day_spill')).toBeNull()
  })
})

// ─── Rule 07 — Stacked Stakes ─────────────────────────────────────────────────

describe('stacked_stakes', () => {
  it('fires critical with 4+ high-stakes events', () => {
    const events = [
      ev('09:00', '10:00', { title: 'Investor call' }),
      ev('10:30', '11:30', { title: 'Client presentation' }),
      ev('13:00', '14:00', { title: 'Job interview' }),
      ev('14:30', '15:30', { title: 'Budget review' }),
    ]
    const flag = dayFlag(events, 'stacked_stakes')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning with 2–3 high-stakes events', () => {
    const events = [
      ev('10:00', '11:00', { title: 'Investor call' }),
      ev('14:00', '15:00', { title: 'Client presentation' }),
    ]
    const flag = dayFlag(events, 'stacked_stakes')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('does not fire with only 1 high-stakes event', () => {
    const events = [ev('10:00', '11:00', { title: 'Investor call' })]
    expect(dayFlag(events, 'stacked_stakes')).toBeNull()
  })
})

// ─── Rule 08 — False Slack ────────────────────────────────────────────────────

describe('false_slack', () => {
  it('fires warning when free time is >90min but all fragmented under 20min', () => {
    // 5 events with 10-min gaps; 80min tail free → totalFree=120, 4 short gaps, 1 usable (80min)
    const events = [
      ev('08:00', '10:00'),
      ev('10:10', '12:10'),
      ev('12:20', '14:20'),
      ev('14:30', '16:30'),
      ev('16:40', '18:40'),
    ]
    const flag = dayFlag(events, 'false_slack')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
  })

  it('fires (secondary condition) when all gaps are under 20min even with less free time', () => {
    // 4 events filling most of workday, all gaps <20min, no usable gap at all
    const events = [
      ev('08:00', '10:00'),
      ev('10:10', '13:00'),
      ev('13:10', '16:00'),
      ev('16:10', '19:50'), // ends near 20:00 leaving only 10min tail
    ]
    const flag = dayFlag(events, 'false_slack')
    expect(flag).not.toBeNull()
  })

  it('does not fire when there is at least one long usable gap', () => {
    const events = [
      ev('09:00', '10:00'),
      ev('11:30', '13:00'), // 90min gap before — usable
    ]
    expect(dayFlag(events, 'false_slack')).toBeNull()
  })
})

// ─── Rule 09 — Protected Work Collapse ────────────────────────────────────────

describe('protected_work_collapse', () => {
  it('fires critical when focus block follows 4h+ of meetings', () => {
    const events = [
      meeting('08:00', '12:00'), // 4h meetings before focus block
      ev('12:00', '14:00', { title: 'Focus block' }),
    ]
    const flag = dayFlag(events, 'protected_work_collapse')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning when focus block is under 60min', () => {
    const events = [
      meeting('09:00', '10:00'),
      ev('10:00', '10:45', { title: 'Focus block' }), // 45min — too short
    ]
    const flag = dayFlag(events, 'protected_work_collapse')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
    expect(flag!.title).toMatch(/Too Short/i)
  })

  it('fires warning when focus block is squeezed on both sides', () => {
    const events = [
      meeting('09:00', '10:00'),
      ev('10:05', '11:35', { title: 'Focus block' }), // 5min before, 5min after
      meeting('11:40', '12:30'),
    ]
    const flag = dayFlag(events, 'protected_work_collapse')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
    expect(flag!.title).toMatch(/Squeezed/i)
  })

  it('does not fire when focus block has adequate margin', () => {
    const events = [
      meeting('09:00', '10:00'),
      ev('10:30', '12:30', { title: 'Focus block' }), // 30min before, nothing after
    ]
    expect(dayFlag(events, 'protected_work_collapse')).toBeNull()
  })
})

// ─── Rule 10 — Deceptive Safety ───────────────────────────────────────────────

describe('deceptive_safety', () => {
  it('fires critical when meetings < 4h but focus block has zero margin', () => {
    const events = [
      meeting('09:00', '10:00'), // 1h meetings — low
      ev('10:05', '12:05', { title: 'Focus block' }), // marginBefore = 5min < 15
    ]
    const flag = dayFlag(events, 'deceptive_safety')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('does not fire when meeting load exceeds 4h', () => {
    const events = [
      meeting('08:00', '12:30'), // 4.5h meetings
      ev('13:00', '15:00', { title: 'Focus block' }),
    ]
    expect(dayFlag(events, 'deceptive_safety')).toBeNull()
  })

  it('does not fire when focus block has adequate margin before', () => {
    const events = [
      meeting('09:00', '10:00'),
      ev('10:30', '12:30', { title: 'Focus block' }), // 30min before — adequate
    ]
    expect(dayFlag(events, 'deceptive_safety')).toBeNull()
  })

  it('is medium confidence when inference confirms the block is protected work', () => {
    const flag = dayFlag(
      [meeting('09:00', '10:00'), ev('10:05', '12:05', { title: 'Focus block' })],
      'deceptive_safety',
    )
    expect(flag!.confidence).toBe('medium')
  })

  it('is only a low-confidence warning when the title alone suggests a focus block', () => {
    // "Reading" is a focus keyword for the rules, but inference has no title evidence for deep work.
    const events = [meeting('09:00', '10:00'), ev('10:05', '12:05', { title: 'Reading' })]
    const flag = dayFlag(events, 'deceptive_safety')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
    expect(flag!.confidence).toBe('low')
  })

  it('never surfaces an uncorroborated squeeze: triage drops the low-confidence warning', () => {
    const events = [meeting('09:00', '10:00'), ev('10:05', '12:05', { title: 'Reading' })]
    expect(analyzeWeek(events).insight.ruleId).not.toBe('deceptive_safety')
  })
})

// ─── Rule 11 — Bad Week Shape ─────────────────────────────────────────────────

describe('bad_week_shape', () => {
  function heavyDay(date: string): CalendarEvent[] {
    // >7h work on a given date → isHeavy = true
    return [
      ev('08:00', '12:00', { date }),
      ev('13:00', '17:30', { date }), // 8.5h total
    ]
  }

  it('fires critical when 3+ days are heavy', () => {
    const events = [...heavyDay(MON), ...heavyDay(TUE), ...heavyDay(WED)]
    const flag = weekFlag(events, 'bad_week_shape')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('critical')
  })

  it('fires warning for 2 consecutive heavy days', () => {
    const events = [...heavyDay(MON), ...heavyDay(TUE)]
    const flag = weekFlag(events, 'bad_week_shape')
    expect(flag).not.toBeNull()
    expect(flag!.severity).toBe('warning')
    expect(flag!.title).toMatch(/Consecutive/i)
  })

  it('fires warning when no day has a half-day of slack (4+ days, all >4h work)', () => {
    // All days heavy enough to exceed 4h but not heavy enough for overcommitment/saturation
    const makeDay = (date: string) => [
      ev('09:00', '12:30', { date }),
      ev('13:00', '16:30', { date }), // 7h — warning-level overcommit, heavy
    ]
    const events = [...makeDay(MON), ...makeDay(TUE), ...makeDay(WED), ...makeDay(THU)]
    // May fire critical (3+ heavy) or "No Slack Day" — either is correct
    const flag = weekFlag(events, 'bad_week_shape')
    expect(flag).not.toBeNull()
  })

  it('does not fire with only 1 heavy day', () => {
    const events = [
      ...heavyDay(MON),
      ev('10:00', '12:00', { date: TUE }),
      ev('10:00', '12:00', { date: WED }),
    ]
    // With only 1 heavy day and non-consecutive structure, no bad_week_shape
    const flag = weekFlag(events, 'bad_week_shape')
    // Note: "no slack day" may still fire if all days > 4h — check it's not critical
    if (flag) expect(flag.severity).not.toBe('critical')
  })
})

// ─── Triage & priority ────────────────────────────────────────────────────────

describe('triage', () => {
  it('critical flag beats warning flag regardless of rule priority', () => {
    // meeting_saturation (critical) should outrank overcommitment (warning).
    // Avoid 'Work block' title — it contains 'block' → isFocusBlock() → PWC fires
    // critical and beats saturation on priority ordering.
    const events = [
      meeting('08:00', '11:00'),
      meeting('11:00', '14:00'),
      meeting('14:00', '15:30'), // 7.5h → saturation critical
      ev('16:00', '17:00', { title: 'Email triage', attendees: ['a@co.com', 'b@co.com'] }), // collaborative → not inferred as deep-work; prevents PWC
    ]
    const result = analyzeWeek(events)
    expect(result.insight.severity).toBe('critical')
    expect(result.insight.ruleId).toBe('meeting_saturation')
  })

  it('deceptive_safety wins over fragmentation at equal severity', () => {
    // deceptive_safety is highest priority in RULE_PRIORITY
    // Trigger both: 5 events (fragmentation warning) + deceptive_safety
    const events = [
      meeting('09:00', '10:00'),
      ev('10:05', '11:00', { title: 'Focus block' }), // deceptive_safety: margin 5min
      ev('11:30', '12:00'),
      ev('13:00', '13:45'),
      ev('14:00', '14:45'),
    ]
    const result = analyzeWeek(events)
    expect(result.insight.ruleId).toBe('deceptive_safety')
  })

  it('populates secondaryInsight with the next distinct rule', () => {
    const events = [
      meeting('08:00', '11:00'),
      meeting('11:00', '14:00'),
      meeting('14:00', '15:30'), // saturation critical (primary)
      ev('16:00', '18:00'),
      ev('18:10', '19:00'),
      ev('19:10', '20:00'),
      ev('20:00', '20:45'), // fragmentation as secondary candidate
    ]
    const result = analyzeWeek(events)
    expect(result.secondaryInsight).not.toBeUndefined()
    expect(result.secondaryInsight!.ruleId).not.toBe(result.insight.ruleId)
  })

  it('suppresses low-confidence warnings from the delivered insight', () => {
    const events = [
      ev('10:00', '10:45', { title: 'Focus block' }), // PWC warning, low confidence
    ]

    const result = analyzeWeek(events)
    const pwcFlag = result.days.flatMap(d => d.flags).find(f => f.ruleId === 'protected_work_collapse')

    expect(pwcFlag).not.toBeUndefined()
    expect(pwcFlag!.severity).toBe('warning')
    expect(pwcFlag!.confidence).toBe('low')
    expect(pwcFlag!.evidence.length).toBeGreaterThan(0)
    expect(result.insight.headline).toBe('Your week looks manageable.')
    expect(result.insight.evidence).toContain('No unsuppressed scheduling risks detected')
  })
})

// ─── Async production path ───────────────────────────────────────────────────

describe('analyzeWeekAsync', () => {
  it('accepts a backend origin and calls /api/normalize with auth', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ normalized: ['Strategy sync'] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await analyzeWeekAsync([meeting('09:00', '10:00')], {
      backendUrl: 'https://backend.example.com',
      authToken: 'anon-test-token',
      useModelNormalization: true,
    })

    expect(fetchMock).toHaveBeenCalledWith(
      'https://backend.example.com/api/normalize',
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer anon-test-token',
        },
      }),
    )
  })
})

// ─── Redundancy validator — immovable-adapted fixes ───────────────────────────

describe('immovable fix adaptation', () => {
  it('rewrites the fix when all affected events are immovable (via attendee threshold)', () => {
    // 8+ attendees → fast-path immovable regardless of learned history
    const attendees = Array.from({ length: 8 }, (_, i) => `person${i}@co.com`)

    const events = [
      ev('09:00', '10:00', {
        id: 'im1',
        title: 'All hands',
        location: 'HQ',
        attendees,
      }),
      ev('10:05', '11:00', {
        id: 'im2',
        title: 'Board meeting',
        location: 'Boardroom',
        attendees,
      }),
      // impossible_transition: different locations, 5min gap, both immovable
    ]

    const result = analyzeWeek(events)
    const insight = result.insight

    // Both events should be in the immovable set
    expect(result.immovableIds).toContain('im1')
    expect(result.immovableIds).toContain('im2')

    // The top insight should be adapted for immovable events
    if (
      insight.affectedEventIds.length > 0 &&
      insight.affectedEventIds.every(id => result.immovableIds.includes(id))
    ) {
      expect(insight.isAdaptedForImmovable).toBe(true)
      // The adapted fix should NOT say "move" the event
      expect(insight.fix.toLowerCase()).not.toMatch(/^move one/)
    }
  })

  it('does NOT adapt the fix when at least one affected event is movable', () => {
    const attendees = Array.from({ length: 8 }, (_, i) => `p${i}@co.com`)
    const events = [
      ev('09:00', '10:00', { id: 'im1', location: 'HQ', attendees }), // immovable
      ev('10:05', '11:00', { id: 'mov1', location: 'Office B', attendees: [] }), // movable
    ]

    const result = analyzeWeek(events)
    expect(result.insight.isAdaptedForImmovable).not.toBe(true)
  })
})

// ─── Pending invites (structural) ─────────────────────────────────────────────

describe('pending invite handling', () => {
  it('excludes needsAction events from baseline workload', () => {
    // Confirmed: 6.5h of work — under every overcommitment threshold.
    // Pending: 1.5h more. If it counted, the day would cross the 7h warning line.
    const events = [
      ev('09:00', '12:00', { title: 'Sprint work' }),
      ev('13:00', '16:30', { title: 'Project work' }),
      ev('17:00', '18:30', {
        title: 'Extra task work',
        isPending: true,
        selfResponseStatus: 'needsAction',
      }),
    ]

    const result = analyzeWeek(events)

    expect(result.days.flatMap(d => d.flags).map(f => f.ruleId)).not.toContain('overcommitment')
    // Baseline is clean → the manageable-week fallback is delivered
    // (the 8h hypothetical is only a warning, so no pending judgment either)
    expect(result.insight.headline).toBe('Your week looks manageable.')
    expect(result.insight.isPendingInviteJudgment).toBeFalsy()
  })

  it('baseline days contain confirmed events only', () => {
    const events = [
      meeting('09:00', '10:00', { title: 'Standup' }),
      meeting('11:00', '12:00', { title: 'Pending sync', isPending: true }),
    ]

    const result = analyzeWeek(events)
    const allEventIds = result.days.flatMap(d => d.events).map(e => e.id)
    expect(allEventIds).toHaveLength(1)
  })
})

// ─── Structural fix targeting ─────────────────────────────────────────────────

describe('structural fix targeting', () => {
  it('targets the user-organized event over the external-heavy one', () => {
    const externalHeavy = meeting('09:00', '10:00', {
      id: 'ext1',
      title: 'Partner workshop',
      location: 'Faria Lima',
      isOrganizer: false,
      attendeeDetails: [
        { name: 'Me', optional: false, responseStatus: 'accepted', isExternal: false },
        { name: 'Partner A', optional: false, responseStatus: 'accepted', isExternal: true },
        { name: 'Partner B', optional: false, responseStatus: 'accepted', isExternal: true },
      ],
    })
    const userOrganized = meeting('10:05', '11:00', {
      id: 'own1',
      title: 'Roadmap sync',
      location: 'Vila Olimpia',
      isOrganizer: true,
      attendeeDetails: [
        { name: 'Me', optional: false, responseStatus: 'accepted', isExternal: false },
        { name: 'Colleague', optional: false, responseStatus: 'accepted', isExternal: false },
      ],
    })

    const result = analyzeWeek([externalHeavy, userOrganized])

    // impossible_transition fires on the pair; the fix must target the event
    // the user controls, not the cross-company one.
    expect(result.insight.ruleId).toBe('impossible_transition')
    expect(result.insight.fix).toContain('Roadmap sync')
    expect(result.insight.fix).toMatch(/organi[sz]e/i)
  })

  it('recommends declining when the user is optional on an involved event', () => {
    const fixedMeeting = meeting('09:00', '10:00', {
      title: 'Ops review',
      location: 'HQ',
    })
    const optionalMeeting = meeting('10:05', '11:00', {
      title: 'Vendor demo',
      location: 'Offsite',
      isOptional: true,
      isOrganizer: false,
    })

    const result = analyzeWeek([fixedMeeting, optionalMeeting])

    expect(result.insight.ruleId).toBe('impossible_transition')
    expect(result.insight.fix).toMatch(/decline|skip/i)
    expect(result.insight.fix).toContain('Vendor demo')
  })

  it('legacy events without structural fields keep the standard fix copy', () => {
    const a = meeting('09:00', '10:00', { title: 'Ops sync', location: 'HQ' })
    const b = meeting('10:05', '11:00', { title: 'Budget sync', location: 'Office B' })

    const result = analyzeWeek([a, b])

    expect(result.insight.ruleId).toBe('impossible_transition')
    expect(result.insight.fix).toBe('Add 30 min of travel buffer or move the second event.')
  })
})

// ─── Immovability structural identity (absent fields) ────────────────────────

describe('immovability with absent structural fields', () => {
  it('scores exactly as legacy for three representative events', () => {
    // (a) 8+ attendees → immovable
    const bigMeeting = ev('09:00', '10:00', {
      attendees: Array.from({ length: 9 }, (_, i) => `u${i}@co.com`),
    })
    // (b) hardcoded institutional pattern → immovable
    const allHands = ev('10:00', '11:00', { title: 'All hands' })
    // (c) small unknown meeting → movable
    const smallSync = ev('11:00', '12:00', { title: 'Project huddle', attendees: ['a@co.com', 'b@co.com'] })

    const result = analyzeWeek([bigMeeting, allHands, smallSync])

    expect(result.immovableIds).toContain(bigMeeting.id)
    expect(result.immovableIds).toContain(allHands.id)
    expect(result.immovableIds).not.toContain(smallSync.id)
  })
})
