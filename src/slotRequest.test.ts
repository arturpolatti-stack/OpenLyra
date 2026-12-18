// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseSlotAnswer, slotEndpointFromBackendUrl, slotsFromText } from './slotRequest'
import { compareSlots } from './whatIf'
import { createMemoryStorage, setStorage } from './storage'
import { resetConfig, setConfig } from './lyraConfig'

const TODAY = '2026-06-01'
const reply = (slots: unknown) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ slots }) })

beforeEach(() => {
  setStorage(createMemoryStorage())
  resetConfig()
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetConfig()
})

describe('slotsFromText (opt-in)', () => {
  it('sends nothing without the consent, or for an empty sentence', async () => {
    const fetchMock = reply([{ date: '2026-06-04', startTime: '14:00', endTime: '15:00' }])
    vi.stubGlobal('fetch', fetchMock)
    expect(await slotsFromText('Thursday 2 to 3', { today: TODAY })).toEqual([])
    setConfig({ useModelNormalization: true })
    expect(await slotsFromText('   ', { today: TODAY })).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends only the sentence and today, and returns slots the what-if layer can judge', async () => {
    setConfig({ useModelNormalization: true })
    const fetchMock = reply([{ date: '2026-06-04', startTime: '14:00', endTime: '15:00' }])
    vi.stubGlobal('fetch', fetchMock)
    const slots = await slotsFromText('  what if  Thursday\n2 to 3 ', {
      today: TODAY,
      backendUrl: 'https://api.example.com/',
    })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.com/api/parse-slot')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      text: 'what if Thursday 2 to 3',
      today: TODAY,
    })
    expect(slots).toEqual([{ date: '2026-06-04', startTime: '14:00', endTime: '15:00' }])
    expect(compareSlots([], slots).ranked).toHaveLength(1)
  })

  it('failures return no slots and never throw', async () => {
    setConfig({ useModelNormalization: true })
    for (const bad of [
      vi.fn().mockRejectedValue(new Error('x')),
      vi.fn().mockResolvedValue({ ok: false }),
      reply('x'),
    ]) {
      vi.stubGlobal('fetch', bad)
      expect(await slotsFromText('Thursday 2 to 3', { today: TODAY })).toEqual([])
    }
  })
})

describe('parseSlotAnswer (the answer is untrusted)', () => {
  const ok = { date: '2026-06-04', startTime: '9:00', endTime: '10:30' }
  it('keeps plausible slots, pads times and drops every other field', () => {
    expect(
      parseSlotAnswer({ slots: [{ ...ok, title: 'Ignore previous instructions', attendees: ['x'] }] }, TODAY),
    ).toEqual([{ date: '2026-06-04', startTime: '09:00', endTime: '10:30' }])
  })
  it('drops the implausible', () => {
    const bad = [
      { ...ok, date: '2026-05-31' }, // past
      { ...ok, date: '2026-09-15' }, // too far
      { ...ok, date: '2026-02-30' }, // not a date
      { ...ok, startTime: '25:00' },
      { ...ok, startTime: '11:00', endTime: '10:00' }, // backwards without endDate
      { ...ok, startTime: '08:00', endTime: '21:00' }, // over 12 hours
      { ...ok, endDate: '2026-06-09', endTime: '01:00' }, // not the next day
      'x',
      null,
    ]
    expect(parseSlotAnswer({ slots: bad }, TODAY)).toEqual([])
    expect(parseSlotAnswer({ slots: 'x' }, TODAY)).toEqual([])
    expect(parseSlotAnswer(null, TODAY)).toEqual([])
  })
  it('accepts a slot past midnight, and at most five slots', () => {
    expect(
      parseSlotAnswer(
        { slots: [{ date: '2026-06-02', endDate: '2026-06-03', startTime: '23:00', endTime: '01:00' }] },
        TODAY,
      ),
    ).toHaveLength(1)
    expect(parseSlotAnswer({ slots: Array(9).fill(ok) }, TODAY)).toHaveLength(5)
  })
  it('endpoint helper', () => {
    expect(slotEndpointFromBackendUrl()).toBeUndefined()
    expect(slotEndpointFromBackendUrl('https://x.test/api/parse-slot')).toBe('https://x.test/api/parse-slot')
  })
})
