/**
 * Event-level predicates shared by the rules.
 */

import type { CalendarEvent } from './types'
import {
  FOCUS_KEYWORDS, STAKES_KEYWORDS, CONTEXTUAL_STAKES_KEYWORDS,
  LIFE_KEYWORDS, FREE_KEYWORDS, MEETING_KEYWORDS,
} from './keywords'
import { durationMinutes } from './time'
import { THRESHOLDS } from './thresholds'

export function isFocusBlock(event: CalendarEvent): boolean {
  if (event.nature?.class === 'deep-work') return true
  const t = event.title.toLowerCase()
  return FOCUS_KEYWORDS.some(k => t.includes(k))
}

export function isStakesEvent(event: CalendarEvent): boolean {
  if (event.nature?.class === 'high-stakes') return true
  const t = event.title.toLowerCase()
  if (STAKES_KEYWORDS.some(k => t.includes(k))) return true

  // Context-dependent: workshop/planning are high-stakes only with physical location or cross-domain attendees
  if (CONTEXTUAL_STAKES_KEYWORDS.some(k => t.includes(k))) {
    const hasPhysicalLocation = !!event.location && !event.location.toLowerCase().includes('online')
    if (hasPhysicalLocation) return true
    const domains = event.attendees.map(a => a.split('@')[1]).filter(Boolean)
    if (new Set(domains).size > 1) return true
  }

  return false
}

export function isLifeEvent(event: CalendarEvent): boolean {
  if (event.nature?.class === 'social' || event.nature?.class === 'personal') return true
  const t = event.title.toLowerCase()
  return LIFE_KEYWORDS.some(k => t.includes(k))
}

export function isFreeBlock(event: CalendarEvent): boolean {
  const t = event.title.toLowerCase()
  return FREE_KEYWORDS.some(k => t.includes(k))
}

export function isMeeting(event: CalendarEvent): boolean {
  if (event.attendees.length > 1) return true
  const t = event.title.toLowerCase()
  return MEETING_KEYWORDS.some(k => t.includes(k))
}

export function isWorkEvent(event: CalendarEvent): boolean {
  return !isLifeEvent(event) && !isFreeBlock(event) && !event.isAllDay
}

export function isSubstantialEvent(event: CalendarEvent): boolean {
  return durationMinutes(event) >= THRESHOLDS.substantialEventMin && !isFreeBlock(event)
}
