// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest'
import {
  analyzeWeek,
  EN_COPY,
  PT_BR_COPY,
  type CalendarEvent,
  type Copy,
  type WeekAnalysis,
} from '../rulesEngine'
import { setStorage, createMemoryStorage } from '../storage'

beforeEach(() => setStorage(createMemoryStorage()))

// ─── A deterministic corpus of weeks that exercises every rule ────────────────

let seed = 2024
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)]
const TITLES = [
  'Standup',
  'Deep work',
  'Board meeting',
  'All hands',
  'Client presentation',
  'Lunch',
  'Interview',
  'Planning workshop',
  '1:1',
  'Coding',
  'Investor call',
  'Flight to NYC',
  'Review',
  'Sprint planning',
]
const LOCATIONS = [null, null, 'Online', 'HQ', 'Cafe', 'Airport']
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

function randomWeek(i: number): CalendarEvent[] {
  return Array.from({ length: 4 + Math.floor(rnd() * 24) }, (_, k) => {
    const start = 7 * 60 + Math.floor(rnd() * 14 * 12) * 5
    const dur = pick([15, 30, 45, 60, 90, 120, 180, 240])
    return {
      id: `w${i}-${k}`,
      title: pick(TITLES),
      date: `2026-05-${18 + Math.floor(rnd() * 5)}`,
      startTime: fmt(Math.min(start, 22 * 60)),
      endTime: fmt(Math.min(start + dur, 23 * 60 + 30)),
      location: pick(LOCATIONS),
      attendees: Array.from({ length: Math.floor(rnd() * 5) }, (_, a) => `p${a}@x.com`),
      ...(rnd() < 0.15 ? { isPending: true, selfResponseStatus: 'needsAction' as const } : {}),
      ...(rnd() < 0.15 ? { isOrganizer: true } : {}),
    }
  })
}

// Random weeks rarely produce a false-slack day, so one is built by hand:
// plenty of apparent free time, all of it in 15-minute fragments.
const FALSE_SLACK_WEEK: CalendarEvent[] = [
  ['08:00', '09:00'],
  ['09:15', '10:00'],
  ['10:15', '11:00'],
  ['11:15', '12:00'],
  ['12:15', '20:00'],
].map(([startTime, endTime], i) => ({
  id: `fs${i}`,
  title: `Task ${i}`,
  date: '2026-05-19',
  startTime,
  endTime,
  location: null,
  attendees: [],
}))

const WEEKS = [FALSE_SLACK_WEEK, ...Array.from({ length: 150 }, (_, i) => randomWeek(i))]

/** Every string the engine shows to a person for one analysis. */
function userFacingStrings(a: WeekAnalysis): string[] {
  const flags = [...a.days.flatMap(d => d.flags), ...a.flags]
  const insights = [a.insight, a.secondaryInsight].filter((x): x is NonNullable<typeof x> => !!x)
  return [
    ...flags.flatMap(f => [f.title, f.detail, ...f.evidence]),
    ...insights.flatMap(i => [i.headline, i.body, i.fix, ...i.evidence]),
  ]
}

const BROKEN = /undefined|NaN|\[object|null/
const ALL_RULES = [
  'bad_week_shape',
  'deceptive_safety',
  'false_slack',
  'fragmentation',
  'impossible_transition',
  'insufficient_recovery',
  'late_day_spill',
  'meeting_saturation',
  'overcommitment',
  'protected_work_collapse',
  'stacked_stakes',
]

describe.each([
  ['en', EN_COPY],
  ['pt-BR', PT_BR_COPY],
] as Array<[string, Copy]>)('%s catalog', (_name, copy) => {
  it('produces complete, well-formed text for every rule across many weeks', () => {
    const seenRules = new Set<string>()
    for (const events of WEEKS) {
      setStorage(createMemoryStorage())
      const analysis = analyzeWeek(events, { copy })
      for (const f of [...analysis.days.flatMap(d => d.flags), ...analysis.flags]) seenRules.add(f.ruleId)
      for (const text of userFacingStrings(analysis)) {
        expect(text.length).toBeGreaterThan(0)
        expect(text).not.toMatch(BROKEN)
      }
    }
    // The corpus must actually exercise the whole rule set, or this test proves little.
    expect([...seenRules].sort()).toEqual(ALL_RULES)
  })

  // Titles come from the calendar, so they are taken out before the words are judged.
  it('speaks plainly: no jargon, no dashes for drama, one space before "min"', () => {
    const JARGON =
      /—|async|assíncron|synchronous|síncron|cognitiv|decompress|collaps|colaps|threshold|\dmin\b/i
    for (const events of WEEKS) {
      setStorage(createMemoryStorage())
      const a = analyzeWeek(events, { copy })
      const insights = [a.insight, a.secondaryInsight].filter(x => x !== undefined)
      const sentences = [
        ...[...a.days.flatMap(d => d.flags), ...a.flags].map(f => f.detail),
        ...insights.flatMap(i => [i.headline, i.body, i.fix]),
      ]
      for (const s of sentences) expect(s.replace(/“[^”]*”/g, '')).not.toMatch(JARGON)
    }
    for (const s of [...Object.values(copy.fixes), ...Object.values(copy.immovableFixes)])
      expect(s).not.toMatch(JARGON)
  })

  it('reports its locale', () => {
    expect(copy.locale).toBeTruthy()
  })
})

describe('pt-BR catalog', () => {
  it('translates flags and insights while the rules decide the same things', () => {
    let compared = 0
    for (const events of WEEKS.slice(0, 60)) {
      setStorage(createMemoryStorage())
      const en = analyzeWeek(events, { copy: EN_COPY })
      setStorage(createMemoryStorage())
      const pt = analyzeWeek(events, { copy: PT_BR_COPY })

      // Same decisions…
      expect(pt.insight.ruleId).toBe(en.insight.ruleId)
      expect(pt.insight.severity).toBe(en.insight.severity)
      expect(pt.days.map(d => d.flags.map(f => `${f.ruleId}:${f.severity}`))).toEqual(
        en.days.map(d => d.flags.map(f => `${f.ruleId}:${f.severity}`)),
      )

      // …different words.
      for (const [i, day] of en.days.entries()) {
        for (const [j, flag] of day.flags.entries()) {
          const translated = pt.days[i].flags[j]
          expect(translated.title).not.toBe(flag.title)
          expect(translated.detail).not.toBe(flag.detail)
          compared++
        }
      }
    }
    expect(compared).toBeGreaterThan(50)
  })

  it('names weekdays in Portuguese', () => {
    expect(PT_BR_COPY.dayLabel('2026-05-18')).toBe('Segunda-feira')
    expect(EN_COPY.dayLabel('2026-05-18')).toBe('Monday')
  })
})

describe('user-facing sentences', () => {
  it('uses the real number of heavy days instead of a fixed "three"', () => {
    expect(EN_COPY.flags.badWeekShape.critical({ days: ['Mon', 'Tue', 'Wed', 'Thu'] })).toContain(
      'Four heavy days',
    )
    expect(EN_COPY.flags.badWeekShape.critical({ days: ['Mon', 'Tue', 'Wed'] })).toContain('Three heavy days')
  })

  it('never leaks the "no neighbouring event" sentinel as minutes', () => {
    expect(EN_COPY.flags.deceptiveSafety.evidence.marginBefore('Deep work', null)).not.toContain('999')
    expect(PT_BR_COPY.flags.deceptiveSafety.evidence.marginBefore('Foco', null)).not.toContain('999')
  })

  it('does not say "0 min" when there is no time at all', () => {
    for (const copy of [EN_COPY, PT_BR_COPY]) {
      const { insufficientRecovery, impossibleTransition } = copy.flags
      const places = { day: 'D', fromTitle: 'A', fromLocation: 'X', toTitle: 'B', toLocation: 'Y' }
      expect(insufficientRecovery.critical({ day: 'D', gapMin: 0 })).not.toMatch(/\d/)
      expect(impossibleTransition.critical({ ...places, gapMin: 0 })).not.toMatch(/\d/)
      expect(impossibleTransition.warning({ ...places, gapMin: -10 })).not.toMatch(/\d/)
    }
  })
})
