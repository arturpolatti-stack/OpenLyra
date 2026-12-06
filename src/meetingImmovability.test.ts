import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  recordSightings,
  isImmovable,
  confirmImmovable,
  getImmovableList,
  syncImmovabilityToBackend,
  createImmovabilityAssessor,
  assessImmovability,
  ORGANIZER_SCORE_CAP,
  EXTERNAL_ATTENDEE_IMMOVABILITY_BONUS,
  type ImmovabilityRecord,
} from './meetingImmovability'
import { getStorage, setStorage } from './storage'
import { setConfig } from './lyraConfig'
import type { CalendarEvent } from './rulesEngine'

// ─── localStorage stub ────────────────────────────────────────────────────────

const store: Record<string, string> = {}
beforeEach(() => {
  Object.keys(store).forEach(k => delete store[k])
  setStorage({
    getItem: k => store[k] ?? null,
    setItem: (k, v) => {
      store[k] = v
    },
    removeItem: k => {
      delete store[k]
    },
  })
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'e1',
    title: 'Weekly Sync',
    date: '2026-05-19',
    startTime: '10:00',
    endTime: '11:00',
    location: null,
    attendees: [],
    ...overrides,
  }
}

const TODAY = '2026-05-19'

// ─── isImmovable ──────────────────────────────────────────────────────────────

describe('isImmovable', () => {
  it('returns true for all-hands by title pattern', () => {
    expect(isImmovable(makeEvent({ title: 'All Hands — May' }))).toBe(true)
  })

  it('returns true for town hall regardless of case', () => {
    expect(isImmovable(makeEvent({ title: 'Town Hall Q2' }))).toBe(true)
  })

  it('returns true when attendees >= 8', () => {
    const attendees = Array.from({ length: 8 }, (_, i) => `user${i}@co.com`)
    expect(isImmovable(makeEvent({ attendees }))).toBe(true)
  })

  it('returns false for a small regular meeting with no history', () => {
    expect(isImmovable(makeEvent({ title: 'Coffee Chat', attendees: ['a@b.com'] }))).toBe(false)
  })

  it('returns false for all-day events regardless of title', () => {
    expect(isImmovable(makeEvent({ title: 'All Hands', isAllDay: true }))).toBe(false)
  })

  it('returns true after score reaches 0.5 through repeated sightings', () => {
    const event = makeEvent({ title: 'Board Review', attendees: Array(6).fill('x@x.com') })
    // 6 attendees → +0.25; hardcoded → +0.50; total = 0.75 ≥ 0.5 on first sighting
    recordSightings([event], TODAY)
    expect(isImmovable(event)).toBe(true)
  })
})

// ─── recordSightings ──────────────────────────────────────────────────────────

describe('recordSightings', () => {
  it('creates a record on first sighting', () => {
    recordSightings([makeEvent({ title: 'Sprint Planning', attendees: ['a@b.com', 'c@d.com'] })], TODAY)
    // Not immovable yet (low score), but record exists in raw storage
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw.length).toBe(1)
    expect(raw[0].seenCount).toBe(1)
    expect(raw[0].attendeeHighWaterMark).toBe(2)
  })

  it('deduplicates: calling twice on the same day does not increment seenCount', () => {
    const event = makeEvent({ title: 'Daily Standup' })
    recordSightings([event], TODAY)
    recordSightings([event], TODAY)
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw[0].seenCount).toBe(1)
  })

  it('increments seenCount on a different day', () => {
    const event = makeEvent({ title: 'Daily Standup' })
    recordSightings([event], '2026-05-19')
    recordSightings([event], '2026-05-20')
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw[0].seenCount).toBe(2)
  })

  it('updates attendeeHighWaterMark when a later sighting has more attendees', () => {
    const base = makeEvent({ title: 'Weekly Review', attendees: ['a@b.com'] })
    const bigger = makeEvent({ title: 'Weekly Review', attendees: ['a@b.com', 'b@c.com', 'c@d.com'] })
    recordSightings([base], '2026-05-12')
    recordSightings([bigger], '2026-05-19')
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw[0].attendeeHighWaterMark).toBe(3)
  })

  it('skips all-day events', () => {
    recordSightings([makeEvent({ title: 'All Hands', isAllDay: true })], TODAY)
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw.length).toBe(0)
  })
})

// ─── confirmImmovable ────────────────────────────────────────────────────────

describe('confirmImmovable', () => {
  it('sets confirmedByUser and score to 1.0 on existing record', () => {
    recordSightings([makeEvent({ title: 'Investor Call' })], TODAY)
    confirmImmovable('Investor Call', TODAY)
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    const rec = raw.find(r => r.titlePattern === 'investor call')
    expect(rec?.confirmedByUser).toBe(true)
    expect(rec?.score).toBe(1.0)
  })

  it('creates a record when none exists yet', () => {
    confirmImmovable('Monthly All Hands', TODAY)
    const raw: ImmovabilityRecord[] = JSON.parse(store['lyra_immovable_meetings'] ?? '[]')
    expect(raw.length).toBe(1)
    expect(raw[0].confirmedByUser).toBe(true)
    expect(raw[0].score).toBe(1.0)
  })
})

// ─── getImmovableList ────────────────────────────────────────────────────────

describe('getImmovableList', () => {
  it('returns only records with score >= 0.5 or confirmed by user', () => {
    recordSightings([makeEvent({ title: 'All Hands Q2', attendees: Array(10).fill('x@x.com') })], TODAY)
    recordSightings([makeEvent({ title: 'Coffee Chat' })], TODAY)
    const list = getImmovableList()
    expect(list.every(r => r.score >= 0.5 || r.confirmedByUser)).toBe(true)
  })

  it('sorts by score descending', () => {
    confirmImmovable('Board Review', TODAY)
    recordSightings([makeEvent({ title: 'All Hands', attendees: Array(8).fill('x@x.com') })], TODAY)
    const list = getImmovableList()
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].score).toBeGreaterThanOrEqual(list[i].score)
    }
  })
})

// ─── Backend sync ────────────────────────────────────────────────────────────

describe('syncImmovabilityToBackend', () => {
  beforeEach(() => setConfig({ syncConsent: true }))

  it('sends nothing without consent, and reports it', () => {
    setConfig({ syncConsent: false })
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)
    expect(syncImmovabilityToBackend([makeEvent()], TODAY, 'https://backend.example.com')).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops as soon as consent is withdrawn', () => {
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)
    expect(syncImmovabilityToBackend([makeEvent()], TODAY, 'https://b.example.com')).toBe(true)
    setConfig({ syncConsent: false })
    expect(syncImmovabilityToBackend([makeEvent()], TODAY, 'https://b.example.com')).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('treats a corrupt stored consent value as no consent', () => {
    getStorage().setItem('lyra_config', JSON.stringify({ syncConsent: 'yes' }))
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(syncImmovabilityToBackend([makeEvent()], TODAY)).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts a backend origin and posts to /api/immovable-patterns with auth', () => {
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)

    syncImmovabilityToBackend(
      [makeEvent({ title: 'All Hands', attendees: ['a@co.com', 'b@co.com'] })],
      TODAY,
      'https://backend.example.com',
      'anon-test-token',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      'https://backend.example.com/api/immovable-patterns',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer anon-test-token',
        },
      }),
    )
  })
})

// ─── assessImmovability (structural signals) ──────────────────────────────────

describe('assessImmovability', () => {
  it('caps the score at ORGANIZER_SCORE_CAP when the user organizes the event', () => {
    // 'All hands' is a hardcoded institutional pattern (base score 1.0) —
    // but the user organizes it, so they control it.
    const a = assessImmovability(makeEvent({ title: 'All Hands — May', isOrganizer: true }))
    expect(a.score).toBeLessThanOrEqual(ORGANIZER_SCORE_CAP)
    expect(a.isImmovable).toBe(false)
  })

  it('user confirmation wins over the organizer cap', () => {
    confirmImmovable('Team retro', TODAY)
    const a = assessImmovability(makeEvent({ title: 'Team retro', isOrganizer: true }))
    expect(a.score).toBe(1.0)
    expect(a.isImmovable).toBe(true)
  })

  it('sets isEscapable when the user is an optional attendee', () => {
    const a = assessImmovability(makeEvent({ title: 'All Hands — May', isOptional: true }))
    // Immovable AND skippable — two distinct dimensions
    expect(a.isImmovable).toBe(true)
    expect(a.isEscapable).toBe(true)
  })

  it('raises the score for non-declined external attendees', () => {
    const a = assessImmovability(
      makeEvent({
        attendeeDetails: [
          { name: 'Me', optional: false, responseStatus: 'accepted', isExternal: false },
          { name: 'Client', optional: false, responseStatus: 'accepted', isExternal: true },
        ],
      }),
    )
    expect(a.score).toBe(EXTERNAL_ATTENDEE_IMMOVABILITY_BONUS)
  })

  it('ignores declined external attendees', () => {
    const a = assessImmovability(
      makeEvent({
        attendeeDetails: [{ name: 'Client', optional: false, responseStatus: 'declined', isExternal: true }],
      }),
    )
    expect(a.score).toBe(0)
  })

  it('prefers live attendeeDetails count (excluding declined) over the attendees list', () => {
    // 9 names in the legacy list, but live details show only 3 still attending.
    const legacyNames = Array.from({ length: 9 }, (_, i) => `u${i}@co.com`)
    const liveDetails = [
      { name: 'A', optional: false, responseStatus: 'accepted' as const, isExternal: false },
      { name: 'B', optional: false, responseStatus: 'accepted' as const, isExternal: false },
      { name: 'C', optional: false, responseStatus: 'tentative' as const, isExternal: false },
      ...Array.from({ length: 6 }, (_, i) => ({
        name: `D${i}`,
        optional: false,
        responseStatus: 'declined' as const,
        isExternal: false,
      })),
    ]
    const a = assessImmovability(makeEvent({ attendees: legacyNames, attendeeDetails: liveDetails }))
    expect(a.isImmovable).toBe(false)

    // Without details, the same event is immovable by raw attendee count.
    const legacy = assessImmovability(makeEvent({ attendees: legacyNames }))
    expect(legacy.isImmovable).toBe(true)
  })

  it('behaves identically to legacy scoring when structural fields are absent', () => {
    // (a) attendee threshold
    const big = assessImmovability(
      makeEvent({
        attendees: Array.from({ length: 8 }, (_, i) => `u${i}@co.com`),
      }),
    )
    expect(big.score).toBe(1.0)
    expect(big.isImmovable).toBe(true)

    // (b) hardcoded pattern
    const hands = assessImmovability(makeEvent({ title: 'Town Hall Q2' }))
    expect(hands.score).toBe(1.0)
    expect(hands.isImmovable).toBe(true)

    // (c) unknown small meeting — no record, no signals
    const small = assessImmovability(makeEvent({ title: 'Pairing session', attendees: ['a@co.com'] }))
    expect(small.score).toBe(0)
    expect(small.isImmovable).toBe(false)
    expect(small.isEscapable).toBe(false)
  })
})

// ─── Accented patterns and one-time storage reads ────────────────────────────

describe('accented title patterns', () => {
  it('treats an accented institutional pattern as immovable', () => {
    expect(isImmovable(makeEvent({ title: 'Reunião geral' }))).toBe(true)
    expect(isImmovable(makeEvent({ title: 'Avaliação anual' }))).toBe(true)
  })

  it('keeps accents in the stored pattern key', () => {
    recordSightings([makeEvent({ title: 'Reunião de diretoria' })], TODAY)
    const raw = JSON.parse(store['lyra_immovable_meetings']) as ImmovabilityRecord[]
    expect(raw[0].titlePattern).toBe('reunião de diretoria')
  })
})

describe('createImmovabilityAssessor', () => {
  it('reads the learned records once, however many events it assesses', () => {
    let reads = 0
    const base = { ...store }
    setStorage({
      getItem: k => {
        reads++
        return base[k] ?? null
      },
      setItem: () => {},
      removeItem: () => {},
    })
    const assessor = createImmovabilityAssessor()
    const readsAfterSetup = reads
    for (let i = 0; i < 25; i++) assessor.assess(makeEvent({ id: `e${i}`, title: `Event ${i}` }))
    expect(reads).toBe(readsAfterSetup)
  })
})
