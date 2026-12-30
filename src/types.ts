/**
 * Shared domain types for the Lyra engine.
 */

export const EVENT_CLASSES = [
  'deep-work',
  'collaborative',
  'high-stakes',
  'administrative',
  'social',
  'personal',
  'travel',
  'recovery',
] as const

export type EventClass = (typeof EVENT_CLASSES)[number]

export type InferenceConfidence = 'high' | 'medium' | 'low'

export interface EventNature {
  class: EventClass
  confidence: InferenceConfidence
  signals: string[]
  assumption: boolean // true when confidence === 'medium' → surface to user
}

export type Language = 'en' | 'pt' | 'es' | 'fr' | 'de' | 'it' | 'unknown'

export interface EventPreScan {
  eventId: string
  attendeeCount: number
  detectedLanguages: Language[]
  normalizedTitle: string // engine-facing; original title unchanged in the event
}

export interface WeekPreScan {
  totalEvents: number
  uniqueAttendees: number
  allLanguages: Language[] // all languages detected across the week
  dominantLanguage: Language // most frequent
  events: EventPreScan[]
}

export type Severity = 'warning' | 'critical'
export type Confidence = 'low' | 'medium' | 'high'

export type RuleId =
  | 'overcommitment'
  | 'fragmentation'
  | 'insufficient_recovery'
  | 'impossible_transition'
  | 'meeting_saturation'
  | 'late_day_spill'
  | 'stacked_stakes'
  | 'false_slack'
  | 'protected_work_collapse'
  | 'deceptive_safety'
  | 'bad_week_shape'

export type Tier = 'non-negotiable' | 'usually-true'

/**
 * One calendar event, as the host maps it from its provider.
 * `id` should be unique per occurrence; duplicates are renamed by sanitizeEvents.
 */
export interface CalendarEvent {
  id: string
  title: string
  normalizedTitle?: string // engine-facing translation; set by pre-scan
  date: string // YYYY-MM-DD
  startTime: string // HH:MM (24h)
  endTime: string // HH:MM (24h)
  /**
   * Local date the event ends on, YYYY-MM-DD. Omit for events that start and end
   * the same day (an `endTime` before `startTime` is then read as ending the next
   * day). When it is after `date`, the event is split into one piece per day.
   * For an all-day event it is the last day, inclusive (a host that reads Google Calendar,
   * whose all-day end date is exclusive, sends the day before it), and it is not split.
   */
  endDate?: string
  location: string | null
  description?: string
  /** Everyone invited, including the person themselves. */
  attendees: string[]
  isAllDay?: boolean
  /**
   * What the calendar says this event is, when it says. `outOfOffice` (Google's type) marks
   * the person as away; the other values are carried as they come and read as ordinary events.
   */
  eventType?: 'default' | 'outOfOffice' | 'focusTime' | 'workingLocation' | 'birthday' | 'fromGmail'
  nature?: EventNature
  /**
   * The event's global identity (iCalendar UID; EventKit's `calendarItemExternalIdentifier`, Google's
   * `iCalUID`), when the host has it. Two events with the same `uid` on the same day and times are one
   * event seen in two calendars, and count once.
   */
  uid?: string
  /** The calendar the event comes from (any stable id the host uses). Lets two copies in different calendars be told apart from two events. */
  calendarId?: string

  /**
   * The repeating event this is one occurrence of (Google's `recurringEventId`, or any id the occurrences
   * share), when the host has it. Only `recurringProblems` reads it; without it, the same title at the same
   * time in several weeks counts as one series.
   */
  seriesId?: string

  // ── Structural reschedulability signals (optional; mapped from Google Calendar) ──
  isOrganizer?: boolean // the user organized this event
  selfResponseStatus?: 'accepted' | 'declined' | 'tentative' | 'needsAction'
  isOptional?: boolean // the user is marked as an optional attendee
  isPending?: boolean // convenience: selfResponseStatus === 'needsAction'
  attendeeDetails?: Array<{
    name: string // displayName or email
    optional: boolean
    responseStatus: 'accepted' | 'declined' | 'tentative' | 'needsAction'
    isExternal: boolean // email domain differs from the user's domain
  }>
}

export interface Flag {
  ruleId: RuleId
  tier: Tier
  severity: Severity
  confidence: Confidence
  title: string // short label
  detail: string // one specific sentence with facts
  evidence: string[] // machine-readable facts that justify the flag
  eventIds: string[] // which events triggered this
  /** Set when the flag is about a conflict rather than load: work booked on top of other work. */
  kind?: 'double_booking'
}

export interface DayAnalysis {
  date: string
  events: CalendarEvent[]
  flags: Flag[]
  totalWorkMinutes: number
  totalMeetingMinutes: number
  isHeavy: boolean // overcommitment warning or worse, OR meeting saturation warning or worse
}

export interface WeekAnalysis {
  days: DayAnalysis[]
  flags: Flag[] // week-level flags (bad_week_shape)
  insight: Insight // primary triaged output for the user
  secondaryInsight?: Insight // next-ranked issue; shown on expansion
  preScan: WeekPreScan // language, attendee, and normalization summary
  immovableIds: string[] // event IDs classified as immovable this week
}

export interface Insight {
  ruleId: RuleId
  severity: Severity
  confidence: Confidence
  headline: string // e.g. "Thursday looks like it breaks."
  body: string // specific facts
  evidence: string[]
  fix: string // single concrete action
  affectedDate: string
  affectedEventIds: string[]
  isAllClear?: boolean // true when nothing needs attention (ruleId/severity are placeholders)
  isAdaptedForImmovable?: boolean // true when fix was rewritten around a fixed meeting
  isPendingInviteJudgment?: boolean // true when a pending (needsAction) invite is what breaks the day
  pendingEventId?: string // the pending invite that tips the analysis to critical
}
