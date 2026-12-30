/**
 * Event-level predicates shared by the rules.
 */

import type { CalendarEvent } from './types'
import {
  FOCUS_KEYWORDS,
  STAKES_KEYWORDS,
  CONTEXTUAL_STAKES_KEYWORDS,
  LIFE_KEYWORDS,
  PREP_KEYWORDS,
  AWAY_DAY_KEYWORDS,
  FREE_KEYWORDS,
  MEETING_KEYWORDS,
} from './keywords'
import { durationMinutes } from './time'
import { hasKeyword, hasWholeWord } from './textMatch'
import { THRESHOLDS } from './thresholds'

export function isFocusBlock(event: CalendarEvent): boolean {
  // Three people or more ("Sprint demo", a research readout) is a meeting whatever its title says.
  if (event.attendees.length > 2) return false
  if (event.nature?.class === 'deep-work') return true
  const t = event.title.toLowerCase()
  return hasKeyword(t, FOCUS_KEYWORDS)
}

/** A block to prepare for something ("Board prep", "Demo rehearsal"), not the thing itself. */
export function isPrepBlock(event: CalendarEvent): boolean {
  return hasKeyword(event.title.toLowerCase(), PREP_KEYWORDS)
}

/**
 * Solo and starting outside the working day: nothing but a title word suggests high
 * stakes ("Bring a board game" at 19:00). The classifier and `isStakesEvent` share this,
 * so the nature and the rules read an event the same way.
 */
export function lacksHighStakesContext(event: CalendarEvent): boolean {
  const hour = parseInt(event.startTime.split(':')[0], 10)
  const { highStakesDayStartHour: from, highStakesDayEndHour: to } = THRESHOLDS.inference
  return (event.attendees?.length ?? 0) === 0 && (hour < from || hour > to)
}

export function isStakesEvent(event: CalendarEvent): boolean {
  // Preparing for a high-stakes event is not a second high-stakes event: stacking
  // "Board prep" on top of "Board meeting" would warn about one meeting twice.
  if (isPrepBlock(event)) return false
  // The dentist is a commitment, not a performance.
  if (event.nature?.class === 'personal') return false
  if (event.nature?.class === 'high-stakes') return true
  const t = event.title.toLowerCase()
  if (hasKeyword(t, STAKES_KEYWORDS) && !lacksHighStakesContext(event)) return true

  // Context-dependent: workshop/planning are high-stakes only with physical location or cross-domain attendees
  if (hasKeyword(t, CONTEXTUAL_STAKES_KEYWORDS)) {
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
  return hasKeyword(t, LIFE_KEYWORDS)
}

/**
 * A personal commitment (the dentist, the school run, a haircut), as opposed to a meal or a workout.
 * Somebody or somewhere is waiting, so getting there takes time and other events give way to it.
 */
export function isPersonalCommitment(event: CalendarEvent): boolean {
  return event.nature?.class === 'personal' && !hasKeyword(event.title.toLowerCase(), LIFE_KEYWORDS)
}

export function isFreeBlock(event: CalendarEvent): boolean {
  const t = event.title.toLowerCase()
  return hasWholeWord(t, FREE_KEYWORDS)
}

/**
 * An all-day event that says the person is away (out of office, holiday, vacation, offline):
 * no meeting should be proposed that day. Judged by the calendar's own type when it has one,
 * by the title otherwise. A declined event never reaches here (it is dropped on the way in).
 */
export function isAwayDay(event: CalendarEvent): boolean {
  if (!event.isAllDay) return false
  if (event.eventType === 'outOfOffice') return true
  if (event.eventType !== undefined && event.eventType !== 'default') return false // a birthday is not an absence
  return hasKeyword(event.title.toLowerCase(), AWAY_DAY_KEYWORDS)
}

/**
 * An all-day event over two days or more that is not an absence (a conference, a trip): the
 * person is not free to meet as usual, but it is not a "no" either. A birthday and other
 * typed events are never one. `endDate` is the last day, inclusive.
 */
export function isLongAllDay(event: CalendarEvent): boolean {
  if (!event.isAllDay || isAwayDay(event)) return false
  if (event.eventType !== undefined && event.eventType !== 'default') return false
  return typeof event.endDate === 'string' && event.endDate > event.date
}

/**
 * An invite the person has not answered. Not yet accepted = not yet real: it does not enter the
 * week's rules or alerts. `tentative` ("maybe") is an answer, so it stays real.
 */
export function isPendingInvite(event: CalendarEvent): boolean {
  return event.isPending === true || event.selfResponseStatus === 'needsAction'
}

/** People, or a title that says meeting. A meal with the team or a workout with a friend is neither. */
export function isMeeting(event: CalendarEvent): boolean {
  if (hasKeyword(event.title.toLowerCase(), LIFE_KEYWORDS) && isLifeEvent(event)) return false
  if (event.attendees.length > 1) return true
  const t = event.title.toLowerCase()
  return hasKeyword(t, MEETING_KEYWORDS)
}

/** Lunch, a workout, a free block, a nap: time that is itself rest, not load. */
export function isRestEvent(event: CalendarEvent): boolean {
  return isLifeEvent(event) || isFreeBlock(event) || event.nature?.class === 'recovery'
}

export function isWorkEvent(event: CalendarEvent): boolean {
  return !isLifeEvent(event) && !isFreeBlock(event) && !event.isAllDay
}

export function isSubstantialEvent(event: CalendarEvent): boolean {
  return durationMinutes(event) >= THRESHOLDS.substantialEventMin && !isFreeBlock(event)
}

const EVIDENT_WORK = [...MEETING_KEYWORDS, ...STAKES_KEYWORDS]

/**
 * Work we have a reason to call work: its title, the calendar, or a group of people says so. A solo
 * block the classifier knows nothing about, or only guessed was deep work from its length
 * (`assumption`), is not enough to say someone works on a Saturday evening: it may as well be a
 * match or a book.
 */
export function isEvidencedWork(e: CalendarEvent): boolean {
  if (!isWorkEvent(e)) return false
  if (e.nature && !e.nature.assumption) return true
  return e.attendees.length > 2 || hasKeyword(e.title.toLowerCase(), EVIDENT_WORK)
}
