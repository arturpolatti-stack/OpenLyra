import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setStorage } from './storage'
import { analyzeWeekAsync, type CalendarEvent } from './rulesEngine'
import { preScanWeekAsync } from './calendarPreScan'
import { canSendCredentials, buildHeaders, parseNormalizedTitles } from './network'
import { getConfig, setConfig } from './lyraConfig'
import { getImmovableList, syncImmovabilityToBackend } from './meetingImmovability'
import { classifyEvent } from './eventInference'

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Reunião de produto',
  date: '2026-05-19',
  startTime: '10:00',
  endTime: '11:00',
  location: null,
  attendees: [],
  ...o,
})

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
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('network helpers', () => {
  it('only allows credentials over https, relative paths or loopback', () => {
    expect(canSendCredentials('https://api.example.com/x')).toBe(true)
    expect(canSendCredentials('/api/normalize')).toBe(true)
    expect(canSendCredentials('http://localhost:3000/x')).toBe(true)
    expect(canSendCredentials('http://evil.example.com/x')).toBe(false)
    expect(canSendCredentials('//evil.example.com/x')).toBe(false)
    expect(canSendCredentials('not a url')).toBe(false)
  })

  it('omits the Authorization header for insecure endpoints', () => {
    expect(buildHeaders('http://evil.example.com', 'secret').Authorization).toBeUndefined()
    expect(buildHeaders('https://ok.example.com', 'secret').Authorization).toBe('Bearer secret')
  })

  it('validates the normalize payload shape', () => {
    expect(parseNormalizedTitles({ normalized: ['a', 'b'] }, 2)).toEqual(['a', 'b'])
    expect(parseNormalizedTitles({ normalized: ['a'] }, 2)).toBeNull()
    expect(parseNormalizedTitles({ normalized: [1, 2] }, 2)).toBeNull()
    expect(parseNormalizedTitles(null, 0)).toBeNull()
    expect(parseNormalizedTitles({ normalized: 'x' }, 1)).toBeNull()
  })
})

describe('preScanWeekAsync resilience', () => {
  it('falls back to local normalization when the payload is malformed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ normalized: [42] }) }))
    const scan = await preScanWeekAsync([ev()], 'https://b.example.com/api/normalize')
    expect(scan.events[0].normalizedTitle).toBe('meeting de produto')
  })

  it('aborts a hanging request and falls back', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')))
          }),
      ),
    )
    const promise = preScanWeekAsync([ev()], 'https://b.example.com/api/normalize')
    await vi.advanceTimersByTimeAsync(6000)
    const scan = await promise
    expect(scan.events[0].normalizedTitle).toBe('meeting de produto')
  })

  it('never sends the token over plain http', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false })
    vi.stubGlobal('fetch', fetchMock)
    await preScanWeekAsync([ev()], 'http://evil.example.com/api/normalize', 'secret')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('syncImmovabilityToBackend also withholds the token on http', () => {
    setConfig({ syncConsent: true })
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)
    syncImmovabilityToBackend([ev()], '2026-05-19', 'http://evil.example.com', 'secret')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })
})

describe('useModelNormalization', () => {
  it('is opt-in: with the default config no title leaves the device', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await analyzeWeekAsync([ev()], { backendUrl: 'https://b.example.com' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('calls the backend once the person has opted in via config', async () => {
    setConfig({ useModelNormalization: true })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ normalized: ['X'] }) })
    vi.stubGlobal('fetch', fetchMock)
    await analyzeWeekAsync([ev()], { backendUrl: 'https://b.example.com' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('skips the backend entirely when disabled in config', async () => {
    setConfig({ useModelNormalization: false })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const r = await analyzeWeekAsync([ev()], { backendUrl: 'https://b.example.com' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(r.preScan.events[0].normalizedTitle).toBe('meeting de produto')
  })

  it('an explicit option overrides the stored config', async () => {
    setConfig({ useModelNormalization: false })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ normalized: ['X'] }) })
    vi.stubGlobal('fetch', fetchMock)
    await analyzeWeekAsync([ev()], { backendUrl: 'https://b.example.com', useModelNormalization: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('localStorage validation', () => {
  it('ignores malformed config fields', () => {
    store.lyra_config = JSON.stringify({ teamSize: 'huge', useModelNormalization: 'yes', extra: 1 })
    expect(getConfig()).toEqual({
      teamSize: 'large',
      useModelNormalization: false,
      syncConsent: false,
      classifyWithModel: false,
    })
  })

  it('ignores a non-object config', () => {
    store.lyra_config = '"oops"'
    expect(getConfig().teamSize).toBe('large')
  })

  it('discards malformed immovability records', () => {
    store.lyra_immovable_meetings = JSON.stringify([
      {
        titlePattern: 'all hands',
        firstSeen: 'a',
        lastSeen: 'b',
        seenCount: 3,
        attendeeHighWaterMark: 9,
        confirmedByUser: true,
        score: 1,
      },
      { titlePattern: 5 },
      null,
    ])
    expect(getImmovableList().map(r => r.titlePattern)).toEqual(['all hands'])
    store.lyra_immovable_meetings = '{"not":"an array"}'
    expect(getImmovableList()).toEqual([])
  })

  it('discards corrections that are not a known event class', () => {
    store.lyra_event_corrections = JSON.stringify({ e1: 'deep-work', e2: 'bogus', __proto__: 'deep-work' })
    expect(classifyEvent(ev({ id: 'e1' }))?.class).toBe('deep-work')
    // 'zzz' is a short solo event with no keyword, so it stays unclassified; either way
    // the bogus correction must not have been applied.
    expect(classifyEvent(ev({ id: 'e2', title: 'zzz', attendees: [] }))?.signals ?? []).not.toContain(
      'user:correction',
    )
  })
})

describe('all-clear insight', () => {
  it('is marked so callers do not mistake it for a real overcommitment warning', async () => {
    const { analyzeWeek } = await import('./rulesEngine')
    const calm = analyzeWeek([ev({ title: 'Reading', startTime: '10:00', endTime: '11:00' })])
    expect(calm.insight.isAllClear).toBe(true)
  })

  it('is not set on a real finding', async () => {
    const { analyzeWeek } = await import('./rulesEngine')
    const day = Array.from({ length: 6 }, (_, i) =>
      ev({
        id: `m${i}`,
        title: 'Sync',
        startTime: `${8 + i * 2}:00`,
        endTime: `${9 + i * 2}:50`,
        attendees: ['a@x.com', 'b@x.com'],
      }),
    )
    expect(analyzeWeek(day).insight.isAllClear).toBeUndefined()
  })
})

describe('sighting date', () => {
  it('does not depend on the order events arrive in', async () => {
    const { analyzeWeek } = await import('./rulesEngine')
    const mon = ev({ id: 'mon', title: 'Standup', date: '2026-05-18' })
    const fri = ev({ id: 'fri', title: 'Standup', date: '2026-05-22' })
    analyzeWeek([mon, fri])
    const first = store.lyra_immovable_meetings
    Object.keys(store).forEach(k => delete store[k])
    analyzeWeek([fri, mon])
    expect(store.lyra_immovable_meetings).toBe(first)
  })
})
