/**
 * "What should I answer?"
 *
 * An invite the person has not answered is not part of the week yet. `decideInvite` puts it there, reads the
 * week again and says which answer costs least, out of five:
 *
 *   accept      it fits, and nothing gets worse
 *   make_room   it does not fit as things are, but one or two changes to the person's own events settle that
 *   propose     another time costs nothing, and asking for it is less trouble than making room
 *   decline     it costs something and the person is optional, or one of a big audience, or cannot be there
 *   your_call   everything has a price, so the engine says the price and leaves the choice alone
 *
 * Making room and asking for another time are weighed on one scale, the effort points of `decide`: moving a
 * block of one's own is less than writing to the organiser, moving a meeting of six is more.
 *
 * Read-only: it answers nothing.
 */

import { decide, EFFORT, type DecideOptions, type Option } from './decide'
import { isPersonalCommitment, isPendingInvite } from './eventPredicates'
import { suggestSlots } from './suggestSlots'
import { DAY_MS, intIn, othersIn, slotOf, usable, weekOf } from './suggestMoves'
import { durationMinutes, toMinutes } from './time'
import type { CalendarEvent } from './types'
import { analyze, diffFlags, prepare, whatIf, type Impact } from './whatIf'

export type InviteAnswer = 'accept' | 'make_room' | 'propose' | 'decline' | 'your_call'

/** Facts behind the answer, for a host to put in a sentence. */
export type InviteReason =
  | 'fits'
  /** It overlaps something that cannot give way. */
  | 'cannot_be_there'
  | 'overlaps'
  /** The day, or the week, would get an alert it does not have. */
  | 'new_alert'
  /** It cuts the person's focus time, their protected window, or makes a run of meetings too long. */
  | 'breaks_rule'
  | 'off_hours'
  | 'optional'
  | 'big_audience'
  /** Another invite, also unanswered, is at the same time. */
  | 'other_invite'

export interface InviteDecision {
  eventId: string
  title: string
  answer: InviteAnswer
  reasons: InviteReason[]
  /** Accepting it as it is. */
  impact: Impact
  /** The person's own changes that would make it fit. */
  room?: Option
  /** Times in the same week that cost nothing, nearest day first. Empty when the invite fits as it is. */
  times: Impact[]
}

export type DecideInviteOptions = Pick<
  DecideOptions,
  'rules' | 'copy' | 'notBefore' | 'now' | 'keep' | 'stepMin' | 'kinds'
>

/** From this many other people on, one more or less in the room changes nothing for the meeting. */
const BIG_AUDIENCE = 15
/** With more people than this, another time is not a reasonable thing to ask. */
const MOST_TO_ASK = 8
const TIMES = 3

const overlaps = (a: CalendarEvent, b: CalendarEvent): boolean =>
  a.date === b.date &&
  toMinutes(a.startTime) < toMinutes(b.endTime) &&
  toMinutes(b.startTime) < toMinutes(a.endTime)

/**
 * The answer to one unanswered invite. `null` when there is no such invite, it lasts all day, it has already
 * started, or the options cannot be used. Never throws.
 */
export function decideInvite(
  week: CalendarEvent[],
  eventId: string,
  options: DecideInviteOptions = {},
): InviteDecision | null {
  const { notBefore = '', keep = [], stepMin = 30, kinds = ['move', 'shorten', 'decline'] } = options
  if (!usable(stepMin, notBefore)) return null
  const { pendingEvents, baseline, copy } = prepare(week, options)
  const invite = pendingEvents.find(e => e.id === eventId)
  if (!invite || invite.isAllDay || !intIn(durationMinutes(invite), 5, 24 * 60)) return null
  if (`${invite.date}T${invite.startTime}` < notBefore) return null

  const rest = week.filter(e => e.id !== eventId)
  const others = othersIn(invite)
  const slot = {
    ...slotOf(invite),
    title: invite.title,
    ...(invite.attendees.length > 0 ? { attendees: invite.attendees } : {}),
  }
  const impact = whatIf(rest, slot, options)

  const conflicts = impact.conflicts.filter(c => !c.pending)
  // Read from the analysis: only there does an event carry what kind it is.
  const known = baseline.days.flatMap(d => d.events)
  const personal = new Set(known.filter(isPersonalCommitment).map(e => e.id))
  const blocked = conflicts.some(c => !c.movable || personal.has(c.id))
  const optional = invite.isOptional === true
  const audience = others >= BIG_AUDIENCE

  const reasons: InviteReason[] = []
  if (blocked) reasons.push('cannot_be_there')
  else if (conflicts.length > 0) reasons.push('overlaps')
  if (impact.newFlags.length > 0) reasons.push('new_alert')
  if (impact.cost.rulesBroken > 0) reasons.push('breaks_rule')
  if (impact.cost.offHours > 0) reasons.push('off_hours')
  const fits = reasons.length === 0
  if (fits) reasons.push('fits')
  if (optional) reasons.push('optional')
  if (audience) reasons.push('big_audience')
  if (impact.conflicts.some(c => c.pending)) reasons.push('other_invite')

  const say = (answer: InviteAnswer, more: Partial<InviteDecision> = {}): InviteDecision => ({
    eventId,
    title: invite.title,
    answer,
    reasons,
    impact,
    times: [],
    ...more,
  })
  if (fits) return say('accept')

  const times = timesFor(invite)
  if (optional || audience) return say('decline', { times })

  const room = blocked || impact.newFlags.length === 0 ? undefined : makeRoom(invite)
  const askEffort = EFFORT.move + EFFORT.ask + EFFORT.person * others
  const canAsk = times.length > 0 && others <= MOST_TO_ASK
  if (room && (!canAsk || room.effort <= askEffort)) return say('make_room', { room, times })
  if (canAsk) return say('propose', { times, ...(room ? { room } : {}) })
  return say(blocked ? 'decline' : 'your_call', { times })

  /** Times that keep every rule and create no alert, on the nearest days first. */
  function timesFor(event: CalendarEvent): Impact[] {
    const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(event.date)) / DAY_MS
    const today = notBefore.slice(0, 10)
    const dates = weekOf(event.date)
      .filter(d => d >= today)
      .sort((a, b) => distance(a) - distance(b))
    return suggestSlots(
      rest,
      {
        dates,
        durationMin: durationMinutes(event),
        stepMin,
        max: 20,
        title: event.title,
        attendees: slot.attendees,
      },
      options,
    )
      .filter(t => `${t.slot.date}T${t.slot.startTime}` >= notBefore)
      .slice(0, TIMES)
  }

  /** Changes to the person's own events after which the invite leaves the week no worse than it was. */
  function makeRoom(event: CalendarEvent): Option | undefined {
    const accepted = week.map(e =>
      e.id === event.id ? { ...e, isPending: false, selfResponseStatus: 'accepted' as const } : e,
    )
    const [worst] = [...impact.newFlags].sort(
      (a, b) => Number(b.flag.severity === 'critical') - Number(a.flag.severity === 'critical'),
    )
    const decision = decide(accepted, {
      ...options,
      kinds: kinds.filter(k => k !== 'ask'),
      about: { ruleId: worst.flag.ruleId, date: worst.date },
      keep: [...keep, event.id],
      maxAlternatives: 5,
    })
    const joined = accepted.filter(e => !isPendingInvite(e))
    return [decision?.best, ...(decision?.alternatives ?? [])].find((option): option is Option => {
      if (!option || option.effect !== 'clears') return false
      const after = option.changes.reduce(
        (list, c) =>
          c.to
            ? list.map(e => (e.id === c.eventId ? { ...e, ...c.to } : e))
            : list.filter(e => e.id !== c.eventId),
        joined,
      )
      const { events: now } = prepare(after, options)
      const there = now.find(e => e.id === event.id)
      if (!there || now.some(e => e.id !== event.id && !e.isAllDay && overlaps(e, there))) return false
      return diffFlags(baseline, analyze(now, copy)).newFlags.length === 0
    })
  }
}
