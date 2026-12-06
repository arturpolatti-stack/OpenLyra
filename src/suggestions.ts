/**
 * In-app suggestions: small nudges shown next to a single event.
 * Separate from the week analysis; the wording comes from the Copy catalog.
 */

import type { CalendarEvent, EventNature } from './types'
import type { Copy } from './copy'
import { EN_COPY } from './copy'
import { GENERIC_TITLES } from './keywords'
import { THRESHOLDS } from './thresholds'
import { durationMinutes, timedEvents, toMinutes } from './time'

const S = THRESHOLDS.suggestions

export interface EventSuggestion {
  type: 'buffer' | 'title' | 'description' | 'duration'
  message: string
  action?: { type: string; minutes?: number }
}

export interface InvitePrompt {
  prompt: string
  eventId: string
}

/**
 * Returns at most ONE suggestion per event. Never fires for social/recovery/personal.
 */
export function getSuggestion(
  event: CalendarEvent,
  nature: EventNature,
  dayEvents: CalendarEvent[],
  copy: Copy = EN_COPY,
): EventSuggestion | null {
  if (nature.confidence === 'low') return null
  if (['social', 'recovery', 'personal'].includes(nature.class)) return null

  // Generic title → suggest renaming first (highest priority)
  if (GENERIC_TITLES.has(event.title.toLowerCase().trim())) {
    return { type: 'title', message: copy.suggestions.genericTitle }
  }

  if (nature.class === 'high-stakes') {
    // No buffer before it
    const prev = timedEvents(dayEvents)
      .filter(e => toMinutes(e.endTime) <= toMinutes(event.startTime))
      .slice(-1)[0]
    if (prev) {
      const bufferBefore = toMinutes(event.startTime) - toMinutes(prev.endTime)
      if (bufferBefore < S.minBufferBeforeHighStakesMin) {
        return {
          type: 'buffer',
          message: copy.suggestions.buffer(bufferBefore, S.suggestedBufferMin),
          action: { type: 'add_buffer', minutes: S.suggestedBufferMin },
        }
      }
    }

    // No description on a high-stakes event
    if (!event.description) {
      return { type: 'description', message: copy.suggestions.highStakesDescription }
    }
  }

  // Deep-work block too short
  if (nature.class === 'deep-work') {
    const minutes = durationMinutes(event)
    if (minutes < S.minFocusBlockMin) {
      return {
        type: 'duration',
        message: copy.suggestions.focusTooShort(minutes, S.suggestedFocusBlockMin),
        action: { type: 'extend_duration', minutes: S.suggestedFocusBlockMin },
      }
    }
  }

  // Collaborative with no attendees listed
  if (nature.class === 'collaborative' && event.attendees.length === 0) {
    return { type: 'description', message: copy.suggestions.collaborativeNoAttendees }
  }

  return null
}

/**
 * Only fires for collaborative or high-stakes events at high confidence,
 * when attendee count suggests someone is missing.
 */
export function getInvitePrompt(
  event: CalendarEvent,
  nature: EventNature,
  copy: Copy = EN_COPY,
): InvitePrompt | null {
  if (nature.confidence !== 'high') return null

  const count = event.attendees.length
  const missingSomeone =
    (nature.class === 'collaborative' && count <= 1) ||
    (nature.class === 'high-stakes' && count === 0)

  return missingSomeone ? { prompt: copy.suggestions.invitePrompt, eventId: event.id } : null
}
