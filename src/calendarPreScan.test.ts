import { describe, it, expect, afterEach, vi } from 'vitest'
import { preScanWeek, preScanWeekAsync } from './calendarPreScan'
import type { CalendarEvent } from './rulesEngine'

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'e1',
    title: 'Meeting',
    date: '2026-05-19',
    startTime: '10:00',
    endTime: '11:00',
    location: null,
    attendees: [],
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Language detection ───────────────────────────────────────────────────────

describe('preScanWeek — language detection', () => {
  it('detects Portuguese from title keywords', () => {
    const scan = preScanWeek([makeEvent({ title: 'Reunião de alinhamento' })])
    expect(scan.events[0].detectedLanguages).toContain('pt')
  })

  it('detects English from title keywords', () => {
    const scan = preScanWeek([makeEvent({ title: 'All Hands — Q2 Kickoff' })])
    expect(scan.events[0].detectedLanguages).toContain('en')
  })

  it('detects multiple languages when both appear', () => {
    const events = [
      makeEvent({ id: 'e1', title: 'Standup diário' }),
      makeEvent({ id: 'e2', title: 'Reunião geral' }),
    ]
    const scan = preScanWeek(events)
    expect(scan.allLanguages).toContain('en')
    expect(scan.allLanguages).toContain('pt')
  })

  it('returns a valid language array for unrecognized titles', () => {
    // tinyld may or may not be initialized depending on environment; result must
    // be a non-empty array of Language values — 'unknown' when no signal is found
    const scan = preScanWeek([makeEvent({ title: 'X42-Delta' })])
    expect(Array.isArray(scan.events[0].detectedLanguages)).toBe(true)
    expect(scan.events[0].detectedLanguages.length).toBeGreaterThan(0)
  })

  it('sets dominantLanguage to the most frequent language', () => {
    const events = [
      makeEvent({ id: 'e1', title: 'Reunião estratégica' }),
      makeEvent({ id: 'e2', title: 'Alinhamento semanal' }),
      makeEvent({ id: 'e3', title: 'All Hands' }),
    ]
    const scan = preScanWeek(events)
    expect(scan.dominantLanguage).toBe('pt')
  })
})

// ─── Title normalization ──────────────────────────────────────────────────────

describe('preScanWeek — title normalization', () => {
  it('translates reunião to meeting', () => {
    const scan = preScanWeek([makeEvent({ title: 'Reunião de produto' })])
    expect(scan.events[0].normalizedTitle.toLowerCase()).toContain('meeting')
  })

  it('translates almoço to lunch', () => {
    const scan = preScanWeek([makeEvent({ title: 'Almoço com cliente' })])
    expect(scan.events[0].normalizedTitle.toLowerCase()).toContain('lunch')
  })

  it('translates treino to workout', () => {
    const scan = preScanWeek([makeEvent({ title: 'Treino manhã' })])
    expect(scan.events[0].normalizedTitle.toLowerCase()).toContain('workout')
  })

  it('leaves English titles unchanged', () => {
    const scan = preScanWeek([makeEvent({ title: 'Focus block — deep work' })])
    expect(scan.events[0].normalizedTitle).toBe('Focus block — deep work')
  })

  it('does not modify the original event title', () => {
    const event = makeEvent({ title: 'Reunião geral' })
    preScanWeek([event])
    expect(event.title).toBe('Reunião geral')
  })

  it('sends the auth token to the model normalization endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ normalized: ['Product meeting'] }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const scan = await preScanWeekAsync(
      [makeEvent({ title: 'Reunião de produto' })],
      'https://backend.example.com/api/normalize',
      'anon-test-token',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      'https://backend.example.com/api/normalize',
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer anon-test-token',
        },
      }),
    )
    expect(scan.events[0].normalizedTitle).toBe('Product meeting')
  })
})

// ─── Attendee counting ────────────────────────────────────────────────────────

describe('preScanWeek — attendee counting', () => {
  it('counts attendees per event', () => {
    const scan = preScanWeek([
      makeEvent({ id: 'e1', attendees: ['a@b.com', 'c@d.com', 'e@f.com'] }),
    ])
    expect(scan.events[0].attendeeCount).toBe(3)
  })

  it('counts unique attendees across the week', () => {
    const scan = preScanWeek([
      makeEvent({ id: 'e1', attendees: ['a@b.com', 'c@d.com'] }),
      makeEvent({ id: 'e2', attendees: ['a@b.com', 'e@f.com'] }),  // a@b.com shared
    ])
    expect(scan.uniqueAttendees).toBe(3)
  })

  it('reports zero attendees for solo events', () => {
    const scan = preScanWeek([makeEvent({ attendees: [] })])
    expect(scan.events[0].attendeeCount).toBe(0)
    expect(scan.uniqueAttendees).toBe(0)
  })
})

// ─── Week summary ─────────────────────────────────────────────────────────────

describe('preScanWeek — week summary', () => {
  it('reports total event count', () => {
    const events = Array.from({ length: 7 }, (_, i) =>
      makeEvent({ id: `e${i}`, title: 'Standup' }),
    )
    expect(preScanWeek(events).totalEvents).toBe(7)
  })

  it('returns an events entry for every input event', () => {
    const events = [makeEvent({ id: 'a' }), makeEvent({ id: 'b' }), makeEvent({ id: 'c' })]
    const scan = preScanWeek(events)
    expect(scan.events).toHaveLength(3)
    expect(scan.events.map(e => e.eventId)).toEqual(['a', 'b', 'c'])
  })
})

describe('preScanWeek — normalisation map', () => {
  it.each([
    ['Aeropuerto', 'airport'],
    ['Presentación', 'presentation'],
    ['Présentation', 'presentation'],
    ['Descanso', 'rest break'],
  ])('normalises %s', (title, expected) => {
    expect(preScanWeek([makeEvent({ title })]).events[0].normalizedTitle.toLowerCase()).toBe(expected)
  })
})
