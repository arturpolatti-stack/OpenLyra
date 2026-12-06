/**
 * LYRA Rules Engine — Realistic Week Model
 * Implements all 11 rules from the product thesis (v4.0)
 *
 * Tiers:
 *   non-negotiable — almost always true (overlap, impossible transition, no recovery, meeting saturation)
 *   usually-true   — strong signals, contextual
 *   contextual     — valuable after learning (not in v1 scope)
 */

import { enrichEvents, type EventNature } from './eventInference'
import { preScanWeek, preScanWeekAsync, type WeekPreScan } from './calendarPreScan'
import { getConfig } from './lyraConfig'
import { sanitizeEvents } from './sanitizeEvents'
import { recordSightings, isImmovable, assessImmovability } from './meetingImmovability'

// ─── Types ────────────────────────────────────────────────────────────────────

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

export interface CalendarEvent {
  id: string
  title: string
  normalizedTitle?: string  // engine-facing translation; set by pre-scan
  date: string        // YYYY-MM-DD
  startTime: string   // HH:MM (24h)
  endTime: string     // HH:MM (24h)
  location: string | null
  attendees: string[]
  isAllDay?: boolean
  nature?: EventNature

  // ── Structural reschedulability signals (optional; mapped from Google Calendar) ──
  isOrganizer?: boolean          // the user organized this event
  selfResponseStatus?: 'accepted' | 'declined' | 'tentative' | 'needsAction'
  isOptional?: boolean           // the user is marked as an optional attendee
  isPending?: boolean            // convenience: selfResponseStatus === 'needsAction'
  attendeeDetails?: Array<{
    name: string                 // displayName or email
    optional: boolean
    responseStatus: 'accepted' | 'declined' | 'tentative' | 'needsAction'
    isExternal: boolean          // email domain differs from the user's domain
  }>
}

export interface Flag {
  ruleId: RuleId
  tier: Tier
  severity: Severity
  confidence: Confidence
  title: string        // short label
  detail: string       // one specific sentence with facts
  evidence: string[]   // machine-readable facts that justify the flag
  eventIds: string[]   // which events triggered this
}

export interface DayAnalysis {
  date: string
  events: CalendarEvent[]
  flags: Flag[]
  totalWorkMinutes: number
  totalMeetingMinutes: number
  isHeavy: boolean   // overcommitment warning or worse, OR meeting saturation warning or worse
}

export interface WeekAnalysis {
  days: DayAnalysis[]
  flags: Flag[]                   // week-level flags (bad_week_shape)
  insight: Insight                // primary triaged output for the user
  secondaryInsight?: Insight      // next-ranked issue; shown on expansion
  preScan: WeekPreScan            // language, attendee, and normalization summary
  immovableIds: string[]          // event IDs classified as immovable this week
}

export interface Insight {
  ruleId: RuleId
  severity: Severity
  confidence: Confidence
  headline: string    // e.g. "Thursday looks like it breaks."
  body: string        // specific facts
  evidence: string[]
  fix: string         // single concrete action
  affectedDate: string
  affectedEventIds: string[]
  isAdaptedForImmovable?: boolean  // true when fix was rewritten around a fixed meeting
  isPendingInviteJudgment?: boolean // true when a pending (needsAction) invite is what breaks the day
  pendingEventId?: string           // the pending invite that tips the analysis to critical
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function durationMinutes(event: CalendarEvent): number {
  return toMinutes(event.endTime) - toMinutes(event.startTime)
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (m === 0) return `${h}h`
  return `${h}h${m}m`
}

function formatMinutes(minutes: number): string {
  return `${minutes}min`
}

function dayLabel(date: string): string {
  const d = new Date(date + 'T12:00:00')
  return d.toLocaleDateString('en-US', { weekday: 'long' })
}

const RULE_CONFIDENCE: Record<RuleId, Confidence> = {
  overcommitment: 'high',
  fragmentation: 'medium',
  insufficient_recovery: 'high',
  impossible_transition: 'high',
  meeting_saturation: 'high',
  late_day_spill: 'high',
  stacked_stakes: 'medium',
  false_slack: 'medium',
  protected_work_collapse: 'low',
  deceptive_safety: 'low',
  bad_week_shape: 'medium',
}

function makeFlag(
  flag: Omit<Flag, 'confidence' | 'evidence'>,
  evidence: string[],
  confidence: Confidence = RULE_CONFIDENCE[flag.ruleId],
): Flag {
  return { ...flag, confidence, evidence }
}

// Event classification

const FOCUS_KEYWORDS = [
  'foco', 'focus', 'deep work', 'deep-work', 'concentra', 'trabalho profundo',
  'bloco', 'block', 'protected', 'solo', 'coding', 'writing', 'reading',
]

const STAKES_KEYWORDS = [
  'interview', 'entrevista',
  'presentation', 'apresentação', 'apresentacao', 'pitch',
  'review', 'revisão', 'revisao',
  'doctor', 'médico', 'medico', 'dentist', 'dentista',
  'flight', 'voo', 'boarding',
  'investor', 'investidor',
  'client', 'cliente',
  'budget', 'orçamento', 'orcamento',
  // Extended: executive and deal-level signals
  'ceo', 'cto', 'cfo', 'board', 'diretoria',
  'demo', 'série', 'serie', 'rodada', 'fundo',
  'due diligence', 'term sheet',
]

// Context-dependent stakes: only high-stakes when at an external location or cross-domain attendees
const CONTEXTUAL_STAKES_KEYWORDS = ['workshop', 'planning', 'planejamento']

const LIFE_KEYWORDS = [
  'jantar', 'dinner', 'almoço', 'almoco', 'lunch', 'brunch',
  'academia', 'gym', 'pilates', 'yoga', 'corrida', 'run',
  'personal', 'pessoal', 'família', 'familia', 'family',
]

const FREE_KEYWORDS = ['free', 'livre', 'disponível', 'disponivel', 'bloqueio', 'blocked']
const MEETING_KEYWORDS = ['reunião', 'reuniao', 'meeting', 'call', 'sync', 'standup', '1:1', '1on1', 'review']

function isFocusBlock(event: CalendarEvent): boolean {
  if (event.nature?.class === 'deep-work') return true
  const t = event.title.toLowerCase()
  return FOCUS_KEYWORDS.some(k => t.includes(k))
}

function isStakesEvent(event: CalendarEvent): boolean {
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

function isLifeEvent(event: CalendarEvent): boolean {
  if (event.nature?.class === 'social' || event.nature?.class === 'personal') return true
  const t = event.title.toLowerCase()
  return LIFE_KEYWORDS.some(k => t.includes(k))
}

function isFreeBlock(event: CalendarEvent): boolean {
  const t = event.title.toLowerCase()
  return FREE_KEYWORDS.some(k => t.includes(k))
}

function isMeeting(event: CalendarEvent): boolean {
  if (event.attendees.length > 1) return true
  const t = event.title.toLowerCase()
  return MEETING_KEYWORDS.some(k => t.includes(k))
}

function isWorkEvent(event: CalendarEvent): boolean {
  return !isLifeEvent(event) && !isFreeBlock(event) && !event.isAllDay
}

function isSubstantialEvent(event: CalendarEvent): boolean {
  return durationMinutes(event) >= 30 && !isFreeBlock(event)
}

/** Returns sorted events for a day, filtering all-day events */
function timedEvents(events: CalendarEvent[]): CalendarEvent[] {
  return events
    .filter(e => !e.isAllDay)
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
}

/** Gap in minutes between two events (negative = overlap) */
function gapBetween(a: CalendarEvent, b: CalendarEvent): number {
  return toMinutes(b.startTime) - toMinutes(a.endTime)
}


/** Compute gap segments in a workday (08:00–20:00) between events */
function workdayGaps(events: CalendarEvent[]): number[] {
  const sorted = timedEvents(events)
  const WORKDAY_START = 8 * 60
  const WORKDAY_END = 20 * 60

  const freeSegments: number[] = []
  let cursor = WORKDAY_START

  for (const e of sorted) {
    const start = Math.max(toMinutes(e.startTime), WORKDAY_START)
    const end = Math.min(toMinutes(e.endTime), WORKDAY_END)
    if (start > cursor) freeSegments.push(start - cursor)
    cursor = Math.max(cursor, end)
  }

  if (cursor < WORKDAY_END) freeSegments.push(WORKDAY_END - cursor)
  return freeSegments.filter(g => g > 0)
}

// ─── Day-level rules ──────────────────────────────────────────────────────────

/** Rule 01 — Overcommitment */
function checkOvercommitment(events: CalendarEvent[], date: string): Flag | null {
  const workEvents = timedEvents(events).filter(isWorkEvent)
  const workMins = workEvents.reduce((sum, e) => sum + durationMinutes(e), 0)

  if (workMins > 9 * 60) {
    return makeFlag({
      ruleId: 'overcommitment',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Overcommitment',
      detail: `${dayLabel(date)} has ${formatDuration(workMins)} of scheduled work — likely unrealistic.`,
      eventIds: workEvents.map(e => e.id),
    }, [
      `${formatDuration(workMins)} scheduled work`,
      'Critical threshold: >9h scheduled work',
    ])
  }
  if (workMins > 7 * 60) {
    return makeFlag({
      ruleId: 'overcommitment',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Overcommitment',
      detail: `${dayLabel(date)} has ${formatDuration(workMins)} of scheduled work — heavy day.`,
      eventIds: workEvents.map(e => e.id),
    }, [
      `${formatDuration(workMins)} scheduled work`,
      'Warning threshold: >7h scheduled work',
    ])
  }
  return null
}

/** Rule 02 — Fragmentation */
function checkFragmentation(events: CalendarEvent[], date: string): Flag | null {
  // Administrative events are expected noise — exclude from fragmentation count
  const fragEvents = timedEvents(events).filter(
    e => !isFreeBlock(e) && e.nature?.class !== 'administrative'
  )
  const count = fragEvents.length

  if (count >= 7) {
    return makeFlag({
      ruleId: 'fragmentation',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Fragmentation',
      detail: `${dayLabel(date)} has ${count} separate events — highly fragmented.`,
      eventIds: fragEvents.map(e => e.id),
    }, [
      `${count} separate events`,
      'Critical threshold: >=7 events',
      'Administrative events excluded from count',
    ])
  }
  if (count >= 5) {
    return makeFlag({
      ruleId: 'fragmentation',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Fragmentation',
      detail: `${dayLabel(date)} has ${count} separate events — cognitive fragmentation risk.`,
      eventIds: fragEvents.map(e => e.id),
    }, [
      `${count} separate events`,
      'Warning threshold: >=5 events',
      'Administrative events excluded from count',
    ])
  }
  return null
}

/** Rule 03 — Insufficient Recovery */
function checkInsufficientRecovery(events: CalendarEvent[], date: string): Flag | null {
  // Only look at gaps BETWEEN events — not the tail after the last one.
  // A day packed 08:00–16:30 with no break should not be saved by an empty evening.
  const sorted = timedEvents(events)
  if (sorted.length < 2) return null

  const WORKDAY_END = 20 * 60
  const interGaps: number[] = []
  for (let i = 0; i < sorted.length - 1; i++) {
    const aEnd = Math.min(toMinutes(sorted[i].endTime), WORKDAY_END)
    const bStart = Math.min(toMinutes(sorted[i + 1].startTime), WORKDAY_END)
    if (bStart > aEnd) interGaps.push(bStart - aEnd)
  }

  const maxGap = interGaps.length > 0 ? Math.max(...interGaps) : 0

  if (maxGap < 20) {
    return makeFlag({
      ruleId: 'insufficient_recovery',
      tier: 'non-negotiable',
      severity: 'critical',
      title: 'No Recovery',
      detail: `${dayLabel(date)} has no gap longer than ${maxGap}min in the workday — critical.`,
      eventIds: [],
    }, [
      `Longest inter-event gap: ${formatMinutes(maxGap)}`,
      'Critical threshold: <20min recovery gap',
      'Tail after the last event excluded',
    ])
  }
  if (maxGap < 45) {
    return makeFlag({
      ruleId: 'insufficient_recovery',
      tier: 'non-negotiable',
      severity: 'warning',
      title: 'Insufficient Recovery',
      detail: `${dayLabel(date)} has no gap longer than ${maxGap}min — not enough to decompress.`,
      eventIds: [],
    }, [
      `Longest inter-event gap: ${formatMinutes(maxGap)}`,
      'Warning threshold: <45min recovery gap',
      'Tail after the last event excluded',
    ])
  }
  return null
}

/** Rule 04 — Impossible Transition */
function checkImpossibleTransition(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events).filter(e => !isFreeBlock(e) && !isLifeEvent(e))
  let worstFlag: Flag | null = null

  // Returns true if an event has no physical location (null, empty, or remote-only)
  const isRemoteOrNull = (e: CalendarEvent) =>
    !e.location || e.location.toLowerCase().includes('online')
  const normalizedLocation = (location: string) => location.trim().toLowerCase()

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]

    // Skip: transitioning into a solo focus block requires no physical movement
    if (isFocusBlock(b) && !b.location) continue

    const gap = gapBetween(a, b)

    const differentLocations =
      a.location &&
      b.location &&
      !isRemoteOrNull(a) &&
      !isRemoteOrNull(b) &&
      normalizedLocation(a.location) !== normalizedLocation(b.location)

    if (differentLocations && gap < 15) {
      const flag: Flag = makeFlag({
        ruleId: 'impossible_transition',
        tier: 'non-negotiable',
        severity: 'critical',
        title: 'Impossible Transition',
        detail: `${gap <= 0 ? 'Overlap' : `Only ${gap}min`} between "${a.title}" (${a.location}) and "${b.title}" (${b.location}) on ${dayLabel(date)}.`,
        eventIds: [a.id, b.id],
      }, [
        `Transition gap: ${formatMinutes(gap)}`,
        `Different physical locations: ${a.location} -> ${b.location}`,
        'Critical threshold: <15min between physical locations',
      ])
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (isSubstantialEvent(a) && isSubstantialEvent(b) && gap < 10 && !(isRemoteOrNull(a) && isRemoteOrNull(b))) {
      // Warning only fires when at least one event has a physical location
      const flag: Flag = makeFlag({
        ruleId: 'impossible_transition',
        tier: 'non-negotiable',
        severity: 'warning',
        title: 'Risky Transition',
        detail: `Only ${gap}min between "${a.title}" and "${b.title}" on ${dayLabel(date)} — no buffer.`,
        eventIds: [a.id, b.id],
      }, [
        `Transition gap: ${formatMinutes(gap)}`,
        'At least one event has a physical location',
        'Warning threshold: <10min between substantial events',
      ])
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}

/** Rule 05 — Meeting Saturation */
function checkMeetingSaturation(events: CalendarEvent[], date: string): Flag | null {
  const meetingEvents = timedEvents(events).filter(isMeeting)
  const meetingMins = meetingEvents.reduce((sum, e) => sum + durationMinutes(e), 0)

  if (meetingMins > 6 * 60) {
    return makeFlag({
      ruleId: 'meeting_saturation',
      tier: 'non-negotiable',
      severity: 'critical',
      title: 'Meeting Saturation',
      detail: `${formatDuration(meetingMins)} of meetings on ${dayLabel(date)} — no capacity left for work.`,
      eventIds: meetingEvents.map(e => e.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      'Critical threshold: >6h meetings',
    ])
  }
  if (meetingMins > 4 * 60) {
    return makeFlag({
      ruleId: 'meeting_saturation',
      tier: 'non-negotiable',
      severity: 'warning',
      title: 'Meeting Saturation',
      detail: `${formatDuration(meetingMins)} of meetings on ${dayLabel(date)} — heavy synchronous load.`,
      eventIds: meetingEvents.map(e => e.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      'Warning threshold: >4h meetings',
    ])
  }
  return null
}

/** Rule 06 — Late-Day Spill */
function checkLateDaySpill(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const workMins = sorted.filter(isWorkEvent).reduce((sum, e) => sum + durationMinutes(e), 0)

  const lateEvents = sorted.filter(e => toMinutes(e.endTime) > 21 * 60)
  const spillEvents = sorted.filter(
    e => toMinutes(e.startTime) >= 20 * 60 + 30 && isWorkEvent(e) && workMins > 6 * 60
  )

  if (lateEvents.length > 0) {
    const e = lateEvents[0]
    return makeFlag({
      ruleId: 'late_day_spill',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Late-Day Spill',
      detail: `"${e.title}" ends at ${e.endTime} on ${dayLabel(date)}.`,
      eventIds: lateEvents.map(e => e.id),
    }, [
      `Latest late event ends at ${e.endTime}`,
      'Critical threshold: event ends after 21:00',
    ])
  }
  if (spillEvents.length > 0) {
    const e = spillEvents[0]
    return makeFlag({
      ruleId: 'late_day_spill',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Late-Day Spill',
      detail: `"${e.title}" starts at ${e.startTime} on ${dayLabel(date)} after ${formatDuration(workMins)} already scheduled.`,
      eventIds: spillEvents.map(e => e.id),
    }, [
      `"${e.title}" starts at ${e.startTime}`,
      `${formatDuration(workMins)} scheduled work before/including late event`,
      'Warning threshold: event starts after 20:30 with >6h work',
    ])
  }
  return null
}

/** Rule 07 — Stacked Stakes */
function checkStackedStakes(events: CalendarEvent[], date: string): Flag | null {
  const stakeEvents = timedEvents(events).filter(isStakesEvent)

  if (stakeEvents.length >= 4) {
    return makeFlag({
      ruleId: 'stacked_stakes',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Stacked Stakes',
      detail: `${stakeEvents.length} high-stakes events on ${dayLabel(date)}: ${stakeEvents.map(e => `"${e.title}"`).join(', ')}.`,
      eventIds: stakeEvents.map(e => e.id),
    }, [
      `${stakeEvents.length} high-stakes events detected`,
      'Critical threshold: >=4 high-stakes events',
      'Detected from title, inferred nature, location, or attendee domain signals',
    ])
  }
  if (stakeEvents.length >= 2) {
    return makeFlag({
      ruleId: 'stacked_stakes',
      tier: 'usually-true',
      severity: 'warning',
      title: 'Stacked Stakes',
      detail: `${stakeEvents.length} high-stakes events on ${dayLabel(date)}: ${stakeEvents.map(e => `"${e.title}"`).join(' + ')}.`,
      eventIds: stakeEvents.map(e => e.id),
    }, [
      `${stakeEvents.length} high-stakes events detected`,
      'Warning threshold: >=2 high-stakes events',
      'Detected from title, inferred nature, location, or attendee domain signals',
    ])
  }
  return null
}

/** Rule 08 — False Slack */
function checkFalseSlack(events: CalendarEvent[], date: string): Flag | null {
  const gapList = workdayGaps(events)
  const totalFreeMin = gapList.reduce((s, g) => s + g, 0)
  const shortGaps = gapList.filter(g => g < 20)
  const usableGaps = gapList.filter(g => g >= 30)

  // Primary: plenty of free time but almost all fragmented
  const primaryCondition = totalFreeMin > 90 && shortGaps.length >= 3 && usableGaps.length <= 1

  // Secondary: less free time but ALL of it is in unusable fragments (extreme fragmentation)
  const secondaryCondition = totalFreeMin > 30 && shortGaps.length >= 3 && usableGaps.length === 0

  if (primaryCondition || secondaryCondition) {
    return makeFlag({
      ruleId: 'false_slack',
      tier: 'usually-true',
      severity: 'warning',
      title: 'False Slack',
      detail: `${dayLabel(date)} looks like it has ${formatDuration(totalFreeMin)} free, but ${shortGaps.length} gaps are under 20min — not usable.`,
      eventIds: [],
    }, [
      `${formatDuration(totalFreeMin)} total apparent free time`,
      `${shortGaps.length} gaps under 20min`,
      `${usableGaps.length} usable gaps of at least 30min`,
    ])
  }
  return null
}

/** Rule 09 — Protected Work Collapse */
function checkProtectedWorkCollapse(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
  let worstFlag: Flag | null = null

  for (const block of focusBlocks) {
    const blockStart = toMinutes(block.startTime)
    const blockEnd = toMinutes(block.endTime)
    const blockDuration = blockEnd - blockStart

    // Meetings before this focus block
    const meetingMinsBefore = sorted
      .filter(e => isMeeting(e) && toMinutes(e.endTime) <= blockStart)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    // Margin: gap before and after
    const prevEvent = sorted.filter(e => toMinutes(e.endTime) <= blockStart).slice(-1)[0]
    const nextEvent = sorted.filter(e => toMinutes(e.startTime) >= blockEnd)[0]
    const marginBefore = prevEvent ? blockStart - toMinutes(prevEvent.endTime) : 999
    const marginAfter = nextEvent ? toMinutes(nextEvent.startTime) - blockEnd : 999

    if (meetingMinsBefore >= 4 * 60) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'critical',
        title: 'Focus Block Won\'t Survive',
        detail: `"${block.title}" at ${block.startTime} on ${dayLabel(date)} follows ${formatDuration(meetingMinsBefore)} of meetings — it won't survive.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `${formatDuration(meetingMinsBefore)} of meetings before focus block`,
        'Critical threshold: >=4h meetings before focus block',
      ])
      if (!worstFlag || worstFlag.severity === 'warning') worstFlag = flag
    } else if (blockDuration < 60) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Focus Block Too Short',
        detail: `"${block.title}" at ${block.startTime} on ${dayLabel(date)} is only ${blockDuration}min — not enough for deep work.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `Focus block duration: ${formatMinutes(blockDuration)}`,
        'Warning threshold: <60min focus block',
      ])
      if (!worstFlag) worstFlag = flag
    } else if (marginBefore < 15 && marginAfter < 15) {
      const flag: Flag = makeFlag({
        ruleId: 'protected_work_collapse',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Focus Block Squeezed',
        detail: `"${block.title}" on ${dayLabel(date)} has only ${marginBefore}min before and ${marginAfter}min after — zero margin.`,
        eventIds: [block.id],
      }, [
        `Focus block: "${block.title}" at ${block.startTime}`,
        `Margin before: ${formatMinutes(marginBefore)}`,
        `Margin after: ${formatMinutes(marginAfter)}`,
        'Warning threshold: both margins <15min',
      ])
      if (!worstFlag) worstFlag = flag
    }
  }

  return worstFlag
}

/** Rule 10 — Deceptive Safety */
function checkDeceptiveSafety(events: CalendarEvent[], date: string): Flag | null {
  const sorted = timedEvents(events)
  const focusBlocks = sorted.filter(isFocusBlock)
  const meetingMins = sorted.filter(isMeeting).reduce((sum, e) => sum + durationMinutes(e), 0)

  // Low meeting count but focus blocks present
  if (meetingMins >= 4 * 60 || focusBlocks.length === 0) return null

  // Fire if ANY focus block has no survival margin — the day looks fine but is secretly fragile
  const squeezedBlocks = focusBlocks.filter(block => {
    const blockStart = toMinutes(block.startTime)
    const blockEnd = toMinutes(block.endTime)
    const prevEvent = sorted.filter(e => toMinutes(e.endTime) <= blockStart).slice(-1)[0]
    const nextEvent = sorted.filter(e => toMinutes(e.startTime) >= blockEnd)[0]
    const marginBefore = prevEvent ? blockStart - toMinutes(prevEvent.endTime) : 999
    const marginAfter = nextEvent ? toMinutes(nextEvent.startTime) - blockEnd : 999
    return marginBefore < 15 || marginAfter < 15
  })

  if (squeezedBlocks.length > 0) {
    const block = squeezedBlocks[0]
    const blockStart = toMinutes(block.startTime)
    const blockEnd = toMinutes(block.endTime)
    const prevEvent = sorted.filter(e => toMinutes(e.endTime) <= blockStart).slice(-1)[0]
    const nextEvent = sorted.filter(e => toMinutes(e.startTime) >= blockEnd)[0]
    const marginBefore = prevEvent ? blockStart - toMinutes(prevEvent.endTime) : 999
    const marginAfter = nextEvent ? toMinutes(nextEvent.startTime) - blockEnd : 999

    return makeFlag({
      ruleId: 'deceptive_safety',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Deceptive Safety',
      detail: `${dayLabel(date)} looks like your best day — low meetings, focus blocks — but "${block.title}" at ${block.startTime} has zero margin. One delay and it collapses.`,
      eventIds: squeezedBlocks.map(b => b.id),
    }, [
      `${formatDuration(meetingMins)} total meeting time`,
      `${focusBlocks.length} focus block(s) detected`,
      `"${block.title}" margin before: ${formatMinutes(marginBefore)}`,
      `"${block.title}" margin after: ${formatMinutes(marginAfter)}`,
    ])
  }
  return null
}

// ─── Week-level rule ──────────────────────────────────────────────────────────

/** Rule 11 — Bad Week Shape */
function checkBadWeekShape(days: DayAnalysis[]): Flag | null {
  const heavyDays = days.filter(d => d.isHeavy)

  // No half-day with meaningful slack (no day with < 4h work)
  const noSlackDay = days.every(d => d.totalWorkMinutes > 4 * 60)

  if (heavyDays.length >= 3) {
    return makeFlag({
      ruleId: 'bad_week_shape',
      tier: 'usually-true',
      severity: 'critical',
      title: 'Bad Week Shape',
      detail: `${heavyDays.map(d => dayLabel(d.date)).join(', ')} are all heavy. Three hard days don't feel like three hard days — they feel like collapse.`,
      eventIds: [],
    }, [
      `${heavyDays.length} heavy days detected`,
      `Heavy days: ${heavyDays.map(d => dayLabel(d.date)).join(', ')}`,
      'Critical threshold: >=3 heavy days',
    ])
  }

  // 2 consecutive heavy days
  for (let i = 0; i < days.length - 1; i++) {
    if (days[i].isHeavy && days[i + 1].isHeavy) {
      return makeFlag({
        ruleId: 'bad_week_shape',
        tier: 'usually-true',
        severity: 'warning',
        title: 'Consecutive Heavy Days',
        detail: `${dayLabel(days[i].date)} and ${dayLabel(days[i + 1].date)} are both heavy back-to-back.`,
        eventIds: [],
      }, [
        `Consecutive heavy days: ${dayLabel(days[i].date)}, ${dayLabel(days[i + 1].date)}`,
        'Warning threshold: 2 heavy days back-to-back',
      ])
    }
  }

  if (noSlackDay && days.length >= 4) {
    return makeFlag({
      ruleId: 'bad_week_shape',
      tier: 'usually-true',
      severity: 'warning',
      title: 'No Slack Day',
      detail: 'No day this week has a meaningful half-day of breathing room.',
      eventIds: [],
    }, [
      `${days.length} analyzed days`,
      'Every analyzed day has >4h scheduled work',
      'Warning threshold: no meaningful half-load day',
    ])
  }

  return null
}

// ─── Triage ───────────────────────────────────────────────────────────────────

/**
 * Priority order for surfacing insights.
 * Critical beats warning; within same severity, order below is the tie-breaker.
 */
const RULE_PRIORITY: RuleId[] = [
  'deceptive_safety',        // hardest to see, highest value
  'impossible_transition',
  'protected_work_collapse',
  'insufficient_recovery',
  'meeting_saturation',
  'stacked_stakes',
  'bad_week_shape',
  'late_day_spill',
  'overcommitment',
  'false_slack',
  'fragmentation',
]

function scoreFlag(flag: Flag): number {
  const severityScore = flag.severity === 'critical' ? 1000 : 0
  const priorityScore = RULE_PRIORITY.length - RULE_PRIORITY.indexOf(flag.ruleId)
  return severityScore + priorityScore
}

function suppressReason(flag: Flag): string | null {
  if (flag.severity === 'critical') return null
  if (flag.confidence === 'low') return 'low_confidence_warning'
  return null
}

function buildInsight(flag: Flag, date: string): Insight {
  const headlines: Record<RuleId, string> = {
    overcommitment: `${dayLabel(date)} looks like it breaks.`,
    fragmentation: `${dayLabel(date)} is too scattered to be productive.`,
    insufficient_recovery: `${dayLabel(date)} has no room to breathe.`,
    impossible_transition: `${dayLabel(date)} has a transition that won't work.`,
    meeting_saturation: `${dayLabel(date)} is all meetings — there's no day left.`,
    late_day_spill: `${dayLabel(date)} spills too far into the evening.`,
    stacked_stakes: `${dayLabel(date)} stacks too many high-stakes events.`,
    false_slack: `${dayLabel(date)} looks free. It isn't.`,
    protected_work_collapse: `${dayLabel(date)}'s focus block probably won't survive.`,
    deceptive_safety: `${dayLabel(date)} looks like your best day. It isn't.`,
    bad_week_shape: 'This week is shaped to collapse.',
  }

  const fixes: Record<RuleId, string> = {
    overcommitment: 'Move one non-critical event to next week or cut it entirely.',
    fragmentation: 'Batch the smaller events into one 30-min block or defer them.',
    insufficient_recovery: 'Protect a 45-min gap mid-day — block it now before something fills it.',
    impossible_transition: 'Add 30 min of travel buffer or move the second event.',
    meeting_saturation: 'Cap tomorrow\'s meetings at 3h — move the rest to async.',
    late_day_spill: 'End the day by 20:00. Move or cancel the late event.',
    stacked_stakes: 'Spread the high-stakes events across the week — move at least one.',
    false_slack: 'Merge the short gaps into one protected 90-min block.',
    protected_work_collapse: 'Move the focus block to a day with fewer meetings before it.',
    deceptive_safety: 'Add at least 15 minutes of buffer before and after each focus block.',
    bad_week_shape: 'Find one day to cut to half-load — even 4h makes a difference.',
  }

  return {
    ruleId: flag.ruleId,
    severity: flag.severity,
    confidence: flag.confidence,
    headline: headlines[flag.ruleId] ?? `${dayLabel(date)} has a problem.`,
    body: flag.detail,
    evidence: flag.evidence,
    fix: fixes[flag.ruleId] ?? 'Review and adjust.',
    affectedDate: date,
    affectedEventIds: flag.eventIds,
  }
}

// ─── Immovability-aware fix copy ──────────────────────────────────────────────

// When the top flag's events are all immovable, the standard fix ("move X")
// is not actionable. These alternatives acknowledge the constraint and redirect
// the user toward what they can actually change.
const IMMOVABLE_FIXES: Record<RuleId, string> = {
  overcommitment:         'These events are fixed. Remove something else from the day to make room.',
  fragmentation:          'These blocks can\'t move. Group other flexible tasks around them instead.',
  insufficient_recovery:  'This block is fixed. Protect a 30-min gap elsewhere — block it now before it fills.',
  impossible_transition:  'Both events are locked in. Start the first one 15 min early to create the buffer you need.',
  meeting_saturation:     'These meetings can\'t move. Turn everything else async and cap responses to 30 min.',
  late_day_spill:         'This event is fixed. Shift your earlier work earlier so the day ends on time.',
  stacked_stakes:         'These are all locked in. Add preparation blocks before each one — book them now.',
  false_slack:            'The schedule is fixed. Merge the apparent gaps into one deliberate 90-min protected block.',
  protected_work_collapse:'The surrounding meetings are immovable. Move your focus block to a lighter day.',
  deceptive_safety:       'These events can\'t shift. Add a 15-min buffer before and after each focus block.',
  bad_week_shape:         'Most of these are fixed. Find one optional event to cut — even one gives the week room.',
}

/** True when the event carries any structural reschedulability field from the provider. */
function hasStructuralSignals(event: CalendarEvent): boolean {
  return (
    event.isOrganizer !== undefined ||
    event.isOptional !== undefined ||
    event.selfResponseStatus !== undefined ||
    event.attendeeDetails !== undefined
  )
}

/**
 * Structural fix targeting: when the involved events carry structural signals,
 * target the most-movable one and choose the verb from facts —
 * decline/skip for optional, move for user-organized, negotiate for
 * immovable-but-mandatory. Returns null when no structural data is present
 * (legacy events keep today's fix copy exactly).
 */
function structuralFix(involved: CalendarEvent[]): string | null {
  const structural = involved.filter(hasStructuralSignals)
  if (structural.length === 0) return null

  const assessed = involved
    .map(e => ({ event: e, assessment: assessImmovability(e) }))
    .sort((a, b) => a.assessment.score - b.assessment.score)

  // Escapability beats movability: declining removes the load entirely.
  const escapable = assessed.find(a => a.assessment.isEscapable)
  if (escapable) {
    return `You're marked optional for "${escapable.event.title}" — decline or skip it.`
  }

  const target = assessed[0]
  if (target.event.isOrganizer === true) {
    return `You organize "${target.event.title}" — move it to a slot that doesn't break the day.`
  }
  if (target.assessment.isImmovable) {
    return `"${target.event.title}" is fixed and mandatory — negotiate the time rather than absorbing it.`
  }
  return null
}

/**
 * Redundancy validator — second reasoning pass before delivering the insight.
 *
 * Walks the ranked flag list and for each candidate:
 *   - If ALL affected events are immovable → keep the flag (it's still a real
 *     problem) but rewrite the fix so it's actionable given the constraint.
 *     If one of them is escapable (user is optional), say so — "you can't
 *     move this, but you can skip it" is the better fix.
 *   - If at least one event is movable → use the standard fix, refined to
 *     target the most-movable event when structural signals are available.
 *
 * This ensures the engine never tells the user to reschedule something that
 * cannot be rescheduled.
 */
function validateAndRefineInsight(
  rankedFlags: Array<{ flag: Flag; date: string }>,
  immovableEventIds: Set<string>,
  fallback: Insight,
  eventsById: Map<string, CalendarEvent>,
): Insight {
  for (const { flag, date } of rankedFlags) {
    const insight = buildInsight(flag, date)

    // No affected events recorded → treat as movable, return as-is
    if (flag.eventIds.length === 0) return insight

    const involved = flag.eventIds
      .map(id => eventsById.get(id))
      .filter((e): e is CalendarEvent => e !== undefined)

    const allImmovable = flag.eventIds.every(id => immovableEventIds.has(id))

    if (allImmovable) {
      // Even an immovable set can have an escape hatch: the user is optional.
      const escapable = involved.find(e => assessImmovability(e).isEscapable)
      return {
        ...insight,
        fix: escapable
          ? `"${escapable.title}" can't move, but you're optional — decline or skip it.`
          : (IMMOVABLE_FIXES[flag.ruleId] ?? insight.fix),
        isAdaptedForImmovable: true,
      }
    }

    const refined = structuralFix(involved)
    return refined ? { ...insight, fix: refined } : insight
  }

  return fallback
}

// ─── Main entry points ────────────────────────────────────────────────────────

function _runCore(
  rawEvents: CalendarEvent[],
  preScan: WeekPreScan,
  recordPatterns: boolean,
): { analysis: WeekAnalysis; usedFallback: boolean } {
  const preScanById = new Map(preScan.events.map(e => [e.eventId, e]))

  // Attach normalized titles so the inference layer works in English
  const normalizedEvents = rawEvents.map(e => ({
    ...e,
    normalizedTitle: preScanById.get(e.id)?.normalizedTitle ?? e.title,
  }))

  // ── Step 2: Record immovability sightings & build immovable ID set ────────
  // Sightings are skipped for hypothetical runs (pending-invite simulation)
  // so unaccepted invites never pollute the learning store.
  const today = rawEvents[0]?.date ?? new Date().toISOString().split('T')[0]
  if (recordPatterns) recordSightings(rawEvents, today)

  const immovableEventIds = new Set(
    rawEvents.filter(e => isImmovable(e)).map(e => e.id),
  )

  // ── Step 3: Enrich events with inferred nature ────────────────────────────
  const events = enrichEvents(normalizedEvents) as CalendarEvent[]

  // Group events by date
  const byDate = new Map<string, CalendarEvent[]>()
  for (const e of events) {
    if (!byDate.has(e.date)) byDate.set(e.date, [])
    byDate.get(e.date)!.push(e)
  }

  const days: DayAnalysis[] = []

  for (const [date, dayEvents] of [...byDate.entries()].sort()) {
    const flags: Flag[] = []

    const f1 = checkOvercommitment(dayEvents, date)
    const f2 = checkFragmentation(dayEvents, date)
    const f3 = checkInsufficientRecovery(dayEvents, date)
    const f4 = checkImpossibleTransition(dayEvents, date)
    const f5 = checkMeetingSaturation(dayEvents, date)
    const f6 = checkLateDaySpill(dayEvents, date)
    const f7 = checkStackedStakes(dayEvents, date)
    const f8 = checkFalseSlack(dayEvents, date)
    const f9 = checkProtectedWorkCollapse(dayEvents, date)
    const f10 = checkDeceptiveSafety(dayEvents, date)

    for (const f of [f1, f2, f3, f4, f5, f6, f7, f8, f9, f10]) {
      if (f) flags.push(f)
    }

    const totalWorkMinutes = timedEvents(dayEvents)
      .filter(isWorkEvent)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    const totalMeetingMinutes = timedEvents(dayEvents)
      .filter(isMeeting)
      .reduce((sum, e) => sum + durationMinutes(e), 0)

    const isHeavy =
      (f1 !== null) ||
      (f5 !== null) ||
      totalWorkMinutes > 7 * 60

    days.push({ date, events: dayEvents, flags, totalWorkMinutes, totalMeetingMinutes, isHeavy })
  }

  // Week-level rule
  const weekFlags: Flag[] = []
  const weekShapeFlag = checkBadWeekShape(days)
  if (weekShapeFlag) weekFlags.push(weekShapeFlag)

  // Triage: collect all flags, pick the highest priority
  const allFlags: Array<{ flag: Flag; date: string }> = [
    ...days.flatMap(d => d.flags.map(f => ({ flag: f, date: d.date }))),
    ...weekFlags.map(f => ({ flag: f, date: days[0]?.date ?? '' })),
  ]

  allFlags.sort((a, b) => scoreFlag(b.flag) - scoreFlag(a.flag))

  // ── Step 4: Redundancy validation ─────────────────────────────────────────
  // Second reasoning pass: before delivering the insight, confirm the fix
  // is actionable. If all affected events are immovable, rewrite the fix
  // to work around the constraint rather than suggesting the impossible.
  const fallbackInsight: Insight = {
    ruleId: 'overcommitment',
    severity: 'warning',
    confidence: 'high',
    headline: 'Your week looks manageable.',
    body: 'No critical issues detected.',
    evidence: ['No unsuppressed scheduling risks detected'],
    fix: 'Keep one focus block protected each day.',
    affectedDate: days[0]?.date ?? '',
    affectedEventIds: [],
  }

  // ── Suppression: remove low-confidence warnings before selecting primary ──
  const surfaceableFlags = allFlags.filter(({ flag }) => !suppressReason(flag))

  const eventsById = new Map(events.map(e => [e.id, e]))

  const insight = validateAndRefineInsight(surfaceableFlags, immovableEventIds, fallbackInsight, eventsById)

  // Secondary insight: next-ranked flag that is distinct from the primary rule
  const secondaryCandidate = surfaceableFlags.find(({ flag }) => flag.ruleId !== insight.ruleId)
  const secondaryInsight = secondaryCandidate
    ? validateAndRefineInsight(
        surfaceableFlags.filter(f => f.flag.ruleId !== insight.ruleId),
        immovableEventIds,
        fallbackInsight,
        eventsById,
      )
    : undefined

  return {
    analysis: {
      days,
      flags: weekFlags,
      insight,
      secondaryInsight,
      preScan,
      immovableIds: [...immovableEventIds],
    },
    usedFallback: surfaceableFlags.length === 0,
  }
}

// ─── Pending invite judgment ──────────────────────────────────────────────────

/**
 * Build the pending-invite insight: the hypothetical week's critical insight,
 * reframed around the invite that causes it. The rule's math carries the
 * judgment; the framing says "this breaks IF you accept".
 */
function buildPendingInviteInsight(
  pendingEvent: CalendarEvent,
  hypotheticalInsight: Insight,
  confirmedById: Map<string, CalendarEvent>,
): Insight {
  const day = dayLabel(hypotheticalInsight.affectedDate)

  // The confirmed events involved in the breakage — when the user organizes
  // them, the chain is theirs to shift, so proposing a new time is realistic.
  const conflictsUserOrganized = hypotheticalInsight.affectedEventIds.some(
    id => id !== pendingEvent.id && confirmedById.get(id)?.isOrganizer === true,
  )

  let fix: string
  if (pendingEvent.isOptional === true) {
    fix = `You're marked optional — decline "${pendingEvent.title}" and ${day} holds.`
  } else if (conflictsUserOrganized) {
    fix = `Propose a new time for "${pendingEvent.title}" before accepting.`
  } else {
    fix = `Negotiate the time before accepting "${pendingEvent.title}" — as invited, it breaks ${day}.`
  }

  return {
    ruleId: hypotheticalInsight.ruleId,
    severity: hypotheticalInsight.severity,
    confidence: 'high',
    headline: `${day} breaks if you accept "${pendingEvent.title}".`,
    body: `You haven't accepted "${pendingEvent.title}" yet. If you do: ${hypotheticalInsight.body}`,
    evidence: [
      `"${pendingEvent.title}" — invite not yet accepted`,
      ...(pendingEvent.isOptional === true ? ['You are marked optional on this invite'] : []),
      ...hypotheticalInsight.evidence,
    ],
    fix,
    affectedDate: hypotheticalInsight.affectedDate,
    affectedEventIds: hypotheticalInsight.affectedEventIds,
    isPendingInviteJudgment: true,
    pendingEventId: pendingEvent.id,
  }
}

/**
 * Pending-invite simulation wrapper around the core engine.
 *
 * 1. The baseline runs on confirmed events only — a pending (needsAction)
 *    invite contributes nothing to severity. Not yet accepted = not yet real.
 * 2. If pending invites exist and the baseline is not already critical,
 *    add them one at a time in chronological order; the first one that tips
 *    the analysis to critical is named in a pending-invite insight.
 * 3. A critical baseline always wins — a day that is already broken is the
 *    higher truth. Materially-same baseline and hypothetical → silence.
 */
function _runAnalysis(rawEvents: CalendarEvent[], preScan: WeekPreScan): WeekAnalysis {
  const pending = rawEvents.filter(e => e.isPending === true)
  const confirmed = rawEvents.filter(e => e.isPending !== true)

  const baseline = _runCore(confirmed, preScan, true)
  if (pending.length === 0) return baseline.analysis

  // A critical baseline outranks any pending-invite judgment.
  if (baseline.analysis.insight.severity === 'critical') return baseline.analysis

  // Attribute by adding pending invites one at a time, chronologically.
  const chronological = [...pending].sort((a, b) =>
    `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`),
  )

  const added: CalendarEvent[] = []
  for (const pendingEvent of chronological) {
    added.push(pendingEvent)
    const hypothetical = _runCore([...confirmed, ...added], preScan, false)

    if (hypothetical.analysis.insight.severity === 'critical') {
      const confirmedById = new Map(confirmed.map(e => [e.id, e]))
      return {
        ...baseline.analysis,
        insight: buildPendingInviteInsight(pendingEvent, hypothetical.analysis.insight, confirmedById),
        secondaryInsight: baseline.usedFallback
          ? baseline.analysis.secondaryInsight
          : baseline.analysis.insight,
      }
    }
  }

  // No pending invite tips the week to critical → silence is also a judgment.
  return baseline.analysis
}

/**
 * Synchronous entry point — uses local regex normalization.
 * Safe for tests, SSR, and offline scenarios.
 */
export function analyzeWeek(input: CalendarEvent[]): WeekAnalysis {
  const rawEvents = sanitizeEvents(input)
  const preScan = preScanWeek(rawEvents)
  return _runAnalysis(rawEvents, preScan)
}

function normalizeEndpointFromBackendUrl(backendUrl?: string): string | undefined {
  if (!backendUrl) return undefined
  const trimmed = backendUrl.replace(/\/+$/, '')
  if (trimmed.endsWith('/api/normalize')) return trimmed
  return `${trimmed}/api/normalize`
}

/**
 * Async entry point — unless `useModelNormalization` is off, calls /api/normalize for model-quality translation,
 * falls back to local regex if unavailable. Use this in the production app.
 */
export async function analyzeWeekAsync(
  input: CalendarEvent[],
  options: { backendUrl?: string; authToken?: string; useModelNormalization?: boolean } = {},
): Promise<WeekAnalysis> {
  const rawEvents = sanitizeEvents(input)

  // Titles only leave the device when the user has opted in (default: on, see lyraConfig).
  const useModel = options.useModelNormalization ?? getConfig().useModelNormalization
  const preScan = useModel
    ? await preScanWeekAsync(
        rawEvents,
        normalizeEndpointFromBackendUrl(options.backendUrl),
        options.authToken,
      )
    : preScanWeek(rawEvents)
  return _runAnalysis(rawEvents, preScan)
}
