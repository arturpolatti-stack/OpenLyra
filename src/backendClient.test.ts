import { describe, it, expect, afterEach, vi } from 'vitest'
import { setConfig } from './lyraConfig'
import {
  confirmImmovable,
  deleteImmovabilityDataFromBackend,
  getImmovableList,
  pullImmovabilityFromBackend,
} from './meetingImmovability'

const BACKEND = 'https://b.example.com'
const rec = (o: Record<string, unknown> = {}) => ({
  titlePattern: 'weekly sync',
  firstSeen: '2026-01-05',
  lastSeen: '2026-12-07',
  seenCount: 20,
  attendeeHighWaterMark: 8,
  confirmedByUser: false,
  score: 0.9,
  ...o,
})
const answer = (body: unknown, ok = true) => vi.fn().mockResolvedValue({ ok, json: async () => body })

afterEach(() => vi.unstubAllGlobals())

describe('pullImmovabilityFromBackend', () => {
  it('asks for nothing without sync consent', async () => {
    const fetchMock = answer({ records: [rec()] })
    vi.stubGlobal('fetch', fetchMock)
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(getImmovableList()).toEqual([])
  })

  it('GETs the endpoint with the token and merges what comes back', async () => {
    setConfig({ syncConsent: true })
    const fetchMock = answer({ records: [rec()] })
    vi.stubGlobal('fetch', fetchMock)
    expect(await pullImmovabilityFromBackend(BACKEND, 'tok')).toBe(1)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://b.example.com/api/immovable-patterns',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer tok' }),
      }),
    )
    expect(getImmovableList().map(r => r.titlePattern)).toEqual(['weekly sync'])
  })

  it('never trusts the remote score', async () => {
    setConfig({ syncConsent: true })
    vi.stubGlobal(
      'fetch',
      answer({ records: [rec({ titlePattern: 'lunch', seenCount: 1, attendeeHighWaterMark: 1, score: 1 })] }),
    )
    await pullImmovabilityFromBackend(BACKEND)
    expect(getImmovableList()).toEqual([])
  })

  it('keeps a confirmation made on this device and the larger counts', async () => {
    setConfig({ syncConsent: true })
    confirmImmovable('Weekly sync', '2026-12-01')
    vi.stubGlobal(
      'fetch',
      answer({ records: [rec({ seenCount: 3, attendeeHighWaterMark: 2, confirmedByUser: false })] }),
    )
    await pullImmovabilityFromBackend(BACKEND)
    const [r] = getImmovableList()
    expect(r.confirmedByUser).toBe(true)
    expect(r.score).toBe(1)
    expect(r.seenCount).toBe(3)
    expect(r.firstSeen).toBe('2026-01-05')
    expect(r.lastSeen).toBe('2026-12-07')
  })

  it('carries a confirmation made on another device', async () => {
    setConfig({ syncConsent: true })
    vi.stubGlobal(
      'fetch',
      answer({
        records: [
          rec({
            titlePattern: 'Tuesday Chat!',
            confirmedByUser: true,
            seenCount: 1,
            attendeeHighWaterMark: 0,
          }),
        ],
      }),
    )
    await pullImmovabilityFromBackend(BACKEND)
    expect(getImmovableList().map(r => r.titlePattern)).toEqual(['tuesday chat'])
  })

  it('drops malformed records and changes nothing on a bad body', async () => {
    setConfig({ syncConsent: true })
    vi.stubGlobal(
      'fetch',
      answer({ records: [rec({ firstSeen: 'yesterday' }), rec({ score: 'high' }), null, 'x'] }),
    )
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(0)
    vi.stubGlobal('fetch', answer({ nope: true }))
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(0)
    vi.stubGlobal('fetch', answer({ records: [] }, false))
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(0)
    expect(getImmovableList()).toEqual([])
  })

  it('swallows network errors', async () => {
    setConfig({ syncConsent: true })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(0)
  })

  it('does not send the token over plain http', async () => {
    setConfig({ syncConsent: true })
    const fetchMock = answer({ records: [] })
    vi.stubGlobal('fetch', fetchMock)
    await pullImmovabilityFromBackend('http://evil.example.com', 'secret')
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
  })

  it('caps how many records it reads and clamps absurd counts', async () => {
    setConfig({ syncConsent: true })
    const many = Array.from({ length: 500 }, (_, i) => rec({ titlePattern: `pattern ${i}`, seenCount: 1e12 }))
    vi.stubGlobal('fetch', answer({ records: many }))
    expect(await pullImmovabilityFromBackend(BACKEND)).toBe(200)
    expect(Math.max(...getImmovableList().map(r => r.seenCount))).toBeLessThanOrEqual(100_000)
  })
})

describe('deleteImmovabilityDataFromBackend', () => {
  it('sends DELETE and reports success on 2xx, even without consent', async () => {
    const fetchMock = answer(null)
    vi.stubGlobal('fetch', fetchMock)
    expect(await deleteImmovabilityDataFromBackend(BACKEND, 'tok')).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://b.example.com/api/immovable-patterns',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('reports failure on a non-2xx answer or a network error', async () => {
    vi.stubGlobal('fetch', answer(null, false))
    expect(await deleteImmovabilityDataFromBackend(BACKEND)).toBe(false)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await deleteImmovabilityDataFromBackend(BACKEND)).toBe(false)
  })

  it('leaves local records alone', async () => {
    confirmImmovable('Weekly sync', '2026-12-01')
    vi.stubGlobal('fetch', answer(null))
    await deleteImmovabilityDataFromBackend(BACKEND)
    expect(getImmovableList()).toHaveLength(1)
  })
})
