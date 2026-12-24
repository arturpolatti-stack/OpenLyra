import { describe, it, expect } from 'vitest'
import { getSuggestion, getInvitePrompt } from './suggestions'
import { PT_BR_COPY } from './copy'
import type { CalendarEvent, EventClass, EventNature } from './types'

const ev = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Board review',
  date: '2026-06-01',
  startTime: '10:00',
  endTime: '11:00',
  location: null,
  attendees: [],
  description: 'Agenda attached',
  ...o,
})
const nature = (cls: EventClass, confidence: EventNature['confidence'] = 'high'): EventNature => ({
  class: cls,
  confidence,
  signals: [],
  assumption: confidence !== 'high',
})

describe('getSuggestion', () => {
  it('never nudges low-confidence or personal-life events', () => {
    expect(getSuggestion(ev({ title: 'Meeting' }), nature('high-stakes', 'low'), [])).toBeNull()
    for (const cls of ['social', 'recovery', 'personal'] as const) {
      expect(getSuggestion(ev({ title: 'Meeting' }), nature(cls), [])).toBeNull()
    }
  })

  it('asks for a specific title first, whatever else is wrong', () => {
    const s = getSuggestion(ev({ title: ' Meeting ', description: undefined }), nature('high-stakes'), [])
    expect(s?.type).toBe('title')
  })

  it('suggests a buffer when a high-stakes event follows another too closely', () => {
    const prev = ev({ id: 'p', title: 'Standup', startTime: '09:00', endTime: '09:55' })
    const s = getSuggestion(ev({ startTime: '10:00' }), nature('high-stakes'), [prev])
    expect(s).toMatchObject({ type: 'buffer', action: { type: 'add_buffer', minutes: 30 } })
    expect(s?.message).toContain('5 min')
  })

  it('asks for a description on a high-stakes event that has none', () => {
    expect(getSuggestion(ev({ description: undefined }), nature('high-stakes'), [])?.type).toBe('description')
    expect(getSuggestion(ev(), nature('high-stakes'), [])).toBeNull()
  })

  it('suggests extending a deep-work block shorter than an hour', () => {
    const s = getSuggestion(
      ev({ title: 'Write spec', startTime: '09:00', endTime: '09:40' }),
      nature('deep-work'),
      [],
    )
    expect(s).toMatchObject({ type: 'duration', action: { type: 'extend_duration', minutes: 90 } })
  })

  it('flags a collaborative event with nobody invited', () => {
    expect(getSuggestion(ev({ title: 'Roadmap sync' }), nature('collaborative'), [])?.type).toBe(
      'description',
    )
    expect(
      getSuggestion(ev({ title: 'Roadmap sync', attendees: ['a@x.com'] }), nature('collaborative'), []),
    ).toBeNull()
  })

  it('speaks the language of the catalog it is given', () => {
    const s = getSuggestion(ev({ title: 'Meeting' }), nature('high-stakes'), [], PT_BR_COPY)
    expect(s?.message).toBe(PT_BR_COPY.suggestions.genericTitle)
  })
})

describe('getInvitePrompt', () => {
  it('only fires at high confidence', () => {
    expect(getInvitePrompt(ev(), nature('high-stakes', 'medium'))).toBeNull()
  })

  it('fires for a lone high-stakes or near-empty collaborative event', () => {
    expect(getInvitePrompt(ev(), nature('high-stakes'))).toEqual({
      prompt: 'Should someone else be in this?',
      eventId: 'e1',
    })
    expect(getInvitePrompt(ev({ attendees: ['a@x.com'] }), nature('collaborative'))).not.toBeNull()
  })

  it('stays quiet when people are already invited', () => {
    expect(getInvitePrompt(ev({ attendees: ['a@x.com'] }), nature('high-stakes'))).toBeNull()
    expect(getInvitePrompt(ev({ attendees: ['a', 'b'] }), nature('collaborative'))).toBeNull()
  })
})
