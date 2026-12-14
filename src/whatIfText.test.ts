// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareSlots } from './whatIf'
import { describeComparison, describeImpact } from './whatIfText'
import { EN_COPY, PT_BR_COPY, type Copy } from './copy'
import { whatIf } from './whatIf'
import type { CalendarEvent } from './types'

const WED = '2026-06-03'
const FRI = '2026-06-05'
const ev = (id: string, title: string, date: string, s: string, e: string, people = 1): CalendarEvent => ({
  id,
  title,
  date,
  startTime: s,
  endTime: e,
  location: null,
  attendees: Array.from({ length: people }, (_, i) => `p${i}@example.com`),
})
const week = (): CalendarEvent[] => [
  ev('sync', 'Team sync', WED, '09:00', '10:00', 3),
  ev('lunch', 'Lunch', WED, '12:00', '13:00'),
  ev('ws', 'Planning session', WED, '14:30', '18:00', 3),
]

describe('describeImpact', () => {
  it('says what a slot costs, in the person’s terms', () => {
    const t = describeImpact(whatIf(week(), { date: WED, startTime: '11:00', endTime: '11:30' }))
    expect(t.slot).toBe('Wednesday 11:00–11:30')
    expect(t.verdict).toBe('costly')
    expect(t.headline).toBe('Wednesday 11:00–11:30 works, at a price.')
    expect(t.reasons).toEqual(['Leaves no free stretch of 2h or more in the day.'])
  })

  it('says how far the longest stretch drops when the day was already short of it', () => {
    const crowded = [ev('a', 'Planning', WED, '09:30', '17:00', 3)]
    const t = describeImpact(whatIf(crowded, { date: WED, startTime: '17:00', endTime: '17:30' }))
    expect(t.reasons).toContain('Your longest free stretch drops from 1h to 30m (you want at least 2h).')
  })

  it('names the window, the overlap and whether the overlapped event can move', () => {
    const t = describeImpact(whatIf(week(), { date: WED, startTime: '12:15', endTime: '15:00' }))
    expect(t.reasons).toContain('Lands in 12:00-13:00, which you keep free of meetings.')
    expect(t.reasons).toContain('Overlaps "Planning session" (14:30–18:00). You could move that one.')
  })

  it('has no reasons for a slot that fits', () => {
    const t = describeImpact(whatIf(week(), { date: FRI, startTime: '10:00', endTime: '10:30' }))
    expect(t.status).toBe('Fits')
    expect(t.reasons).toEqual([])
  })

  it('speaks Portuguese with the Portuguese catalog', () => {
    const t = describeImpact(
      whatIf(week(), { date: WED, startTime: '11:00', endTime: '11:30' }, { copy: PT_BR_COPY }),
      PT_BR_COPY,
    )
    expect(t.slot).toBe('Quarta-feira 11:00–11:30')
    expect(t.headline).toBe('Quarta-feira 11:00–11:30 funciona, mas tem custo.')
    expect(t.status).toBe('Tem custo')
  })

  it('falls back to English for a catalog that has no what-if wording', () => {
    const bare: Copy = { ...EN_COPY, whatIf: undefined }
    expect(
      describeImpact(whatIf(week(), { date: FRI, startTime: '10:00', endTime: '10:30' }), bare).status,
    ).toBe('Fits')
  })
})

describe('describeComparison', () => {
  const slots = [
    { date: WED, startTime: '11:00', endTime: '11:30' },
    { date: FRI, startTime: '10:00', endTime: '10:30' },
  ]

  it('names the cleanest slot', () => {
    const t = describeComparison(compareSlots(week(), slots))
    expect(t.summary).toBe('Friday 10:00–10:30 is the cleanest option.')
    expect(t.slots.map(s => s.verdict)).toEqual(['clean', 'costly'])
  })

  it('names the cheapest when none is clean, and says none fits when all are blocked or empty', () => {
    expect(describeComparison(compareSlots(week(), [slots[0]])).summary).toBe(
      'None of these is clean. Wednesday 11:00–11:30 costs the least.',
    )
    expect(describeComparison(compareSlots(week(), [])).summary).toBe('No times to compare.')
  })
})
