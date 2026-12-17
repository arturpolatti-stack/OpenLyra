// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classQuestions, classQuestionsAsync } from './classQuestions'
import { createMemoryStorage, setStorage } from './storage'
import { resetConfig, setConfig } from './lyraConfig'
import type { CalendarEvent } from './types'

const ev = (id: string, title: string, startTime: string, endTime: string): CalendarEvent => ({
  id,
  title,
  date: '2026-06-02',
  startTime,
  endTime,
  isAllDay: false,
  location: null,
  attendees: ['me@example.com'],
})
const week = [ev('a', 'Zorbing plan', '10:00', '11:00'), ev('b', 'Quokka plan', '14:00', '15:00')]

beforeEach(() => {
  setStorage(createMemoryStorage())
  resetConfig()
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetConfig()
})

describe('classQuestionsAsync', () => {
  it('without the opt-in it is classQuestions, and nothing is sent', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await classQuestionsAsync(week)).toEqual(classQuestions(week))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('with the opt-in, a title the model translates into something known is not asked about', async () => {
    expect(classQuestions(week).map(q => q.title)).toContain('Zorbing plan')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ normalized: ['Lunch break', 'Quokka plan'] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const asked = (
      await classQuestionsAsync(week, { useModelNormalization: true, backendUrl: 'https://b.example' })
    ).map(q => q.title)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://b.example/api/normalize')
    expect(asked).not.toContain('Zorbing plan')
    expect(asked).toContain('Quokka plan')
  })

  it('follows the stored opt-in when the option is absent', async () => {
    setConfig({ useModelNormalization: true })
    const fetchMock = vi.fn().mockResolvedValue({ ok: false })
    vi.stubGlobal('fetch', fetchMock)
    await classQuestionsAsync(week)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a failed call falls back to the local reading', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await classQuestionsAsync(week, { useModelNormalization: true })).toEqual(classQuestions(week))
  })

  it('max 0 asks nothing and sends nothing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await classQuestionsAsync(week, { max: 0, useModelNormalization: true })).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
