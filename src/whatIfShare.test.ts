// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareSlots } from './whatIf'
import { toShareable } from './whatIfShare'
import { confirmImmovable } from './meetingImmovability'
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

const SECRETS = ['Oncology follow-up', 'Therapy with Dr Lima', 'Interview at Acme']

const week = (): CalendarEvent[] => [
  ev('sync', SECRETS[0], WED, '09:00', '10:00', 3),
  ev('lunch', 'Lunch', WED, '12:00', '13:00'),
  ev('ws', SECRETS[1], WED, '14:30', '18:00', 3),
  ev('iv', SECRETS[2], FRI, '15:00', '16:00', 2),
]

const slots = [
  { date: WED, startTime: '11:00', endTime: '11:30', title: 'Secret agenda from the assistant' },
  { date: FRI, startTime: '10:00', endTime: '10:30' },
  { date: FRI, startTime: '15:15', endTime: '15:45' },
]

describe('toShareable', () => {
  it('gives each slot a status and the focus it would cost, best first', () => {
    confirmImmovable(SECRETS[2], FRI)
    const out = toShareable(compareSlots(week(), slots))
    expect(out.slots.map(s => [s.startTime, s.status])).toEqual([
      ['10:00', 'free'],
      ['11:00', 'costs'],
      ['15:15', 'blocked'],
    ])
    expect(out.slots[1].focusLostMin).toBe(30)
    expect(out.best).toEqual(out.slots[0])
    expect(out.mayBook).toBe(false)
  })

  it('has no best when nothing is free', () => {
    const out = toShareable(compareSlots(week(), [slots[0]]))
    expect(out.best).toBeNull()
  })

  it('carries nothing but dates, times, status and minutes: no titles, ids, alerts or rule names', () => {
    confirmImmovable(SECRETS[2], FRI)
    const out = toShareable(compareSlots(week(), slots))
    const text = JSON.stringify(out)
    for (const secret of [
      ...SECRETS,
      'Secret agenda',
      'Lunch',
      'sync',
      'ws',
      '"rule"',
      'window',
      'protected',
      'p0@example.com',
    ]) {
      expect(text).not.toContain(secret)
    }
    for (const s of out.slots) {
      expect(Object.keys(s).sort()).toEqual(['date', 'endTime', 'focusLostMin', 'startTime', 'status'])
    }
    expect(Object.keys(out).sort()).toEqual(['best', 'mayBook', 'slots'])
  })

  it('is an allow-list: a field added to the full result does not leak', () => {
    const full = compareSlots(week(), slots)
    const widened = {
      ...full,
      ranked: full.ranked.map(i => ({
        ...i,
        privateNote: 'Therapy with Dr Lima',
        slot: { ...i.slot, reason: 'Therapy' },
      })),
    }
    expect(JSON.stringify(toShareable(widened as never))).not.toContain('Therapy')
  })
})
