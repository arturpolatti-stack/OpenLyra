import type { CSSProperties, ReactNode } from 'react'
import type { CalendarEvent, RuleId, Severity } from '@engine/rulesEngine'
import { ruleReason } from '../lib/rules'
import { longDate, toMinutes } from '../lib/format'
import './DayTimeline.css'

export interface DayTimelineProps {
  date: string
  events: CalendarEvent[]
  /** Events the insight is about. They take the risk tint and say why. */
  flaggedIds?: string[]
  ruleId?: RuleId
  severity?: Severity
  /** Where two flagged events are closer than this, a red line marks the break and a note names the gap. */
  bridgeUnderMin?: number
  /** Pixels per hour. The day is drawn to scale, so a short gap looks short. */
  hourPx?: number
}

interface Placed {
  e: CalendarEvent
  top: number
  height: number
  kind: 'risk' | 'pending' | 'plain'
}

interface Note {
  top: number
  tone: 'risk' | 'quiet'
  text: ReactNode
}

const PAD = 10
const NOTE_H = 40
const hours = (t: string) => toMinutes(t) / 60
const span = (e: CalendarEvent) => `${e.startTime}–${e.endTime}`

/**
 * The day as Lyra draws it: hours down the side, each event placed by time,
 * the flagged ones in the risk tint, a red line where the day breaks and a
 * note in the margin, in Lyra's own voice, saying what the gap means.
 */
export function DayTimeline({
  date,
  events,
  flaggedIds = [],
  ruleId,
  severity = 'critical',
  bridgeUnderMin = 30,
  hourPx = 44,
}: DayTimelineProps) {
  const allDay = events.filter(e => e.isAllDay)
  const timed = events.filter(e => !e.isAllDay).sort((a, b) => a.startTime.localeCompare(b.startTime))
  if (timed.length === 0) {
    return (
      <p className="ly-fine">
        {allDay.length ? `All day: ${allDay.map(e => e.title).join(', ')}` : 'Nothing booked.'}
      </p>
    )
  }

  let from = Math.floor(Math.min(...timed.map(e => hours(e.startTime))))
  let to = Math.ceil(Math.max(...timed.map(e => hours(e.endTime))))
  if (to - from < 3) to = from + 3
  if (from < 0) from = 0
  const y = (h: number) => PAD + (h - from) * hourPx

  const placed: Placed[] = timed.map(e => {
    const top = Math.round(y(hours(e.startTime)) + 1)
    const height = Math.max(16, Math.round((hours(e.endTime) - hours(e.startTime)) * hourPx - 2))
    const kind = e.isPending ? 'pending' : flaggedIds.includes(e.id) ? 'risk' : 'plain'
    return { e, top, height, kind }
  })

  // Where two flagged events nearly touch, that is where the day breaks.
  const notes: Note[] = []
  let breakAt: number | undefined
  for (let i = 0; i < timed.length - 1; i++) {
    const a = timed[i]
    const b = timed[i + 1]
    if (!flaggedIds.includes(a.id) || !flaggedIds.includes(b.id)) continue
    const gap = toMinutes(b.startTime) - toMinutes(a.endTime)
    if (gap < 0 || gap >= bridgeUnderMin) continue
    breakAt = Math.round(y(hours(b.startTime)))
    notes.push({
      top: breakAt - 26,
      tone: 'risk',
      text: gap === 0 ? 'No time between them.' : `Only ${gap} min between them.`,
    })
    break
  }
  for (const p of placed) {
    if (p.kind === 'pending') notes.push({ top: p.top, tone: 'quiet', text: 'Not accepted yet.' })
  }
  // Margin notes run two lines; keep each clear of the one above it.
  notes.sort((a, b) => a.top - b.top)
  for (let i = 1; i < notes.length; i++) {
    notes[i].top = Math.max(notes[i].top, notes[i - 1].top + NOTE_H)
  }
  const hasNotes = notes.length > 0
  const height = Math.round(y(to) + PAD)

  return (
    <figure
      className="ly-tl"
      data-notes={hasNotes || undefined}
      data-severity={severity}
      style={{ height } as CSSProperties}
      aria-label={`${longDate(date)}: ${timed.length} ${timed.length === 1 ? 'event' : 'events'}`}
    >
      {allDay.length > 0 && <p className="ly-tl__allday">All day: {allDay.map(e => e.title).join(', ')}</p>}
      {Array.from({ length: to - from + 1 }, (_, k) => (
        <span key={k} aria-hidden="true">
          <span className="ly-tl__hl" style={{ top: y(from + k) - 8, '--k': k } as CSSProperties}>
            {String(from + k).padStart(2, '0')}:00
          </span>
          <i className="ly-tl__ln" style={{ top: y(from + k), '--k': k } as CSSProperties} />
        </span>
      ))}
      <ol className="ly-tl__events">
        {placed.map((p, k) => (
          <li
            key={p.e.id}
            className="ly-ev"
            data-kind={p.kind}
            data-inline={p.height < 30 || undefined}
            style={{ top: p.top, height: p.height, '--k': k } as CSSProperties}
          >
            <span className="ly-ev__t">{p.e.title}</span>
            <span className="ly-ev__s">
              {p.kind === 'risk' && ruleId ? (
                <>
                  <b>{ruleReason(ruleId)}</b> · {span(p.e)}
                </>
              ) : p.kind === 'pending' ? (
                <>Not accepted · {span(p.e)}</>
              ) : (
                <>
                  {span(p.e)}
                  {p.e.location && <> · {p.e.location}</>}
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
      {breakAt !== undefined && (
        <>
          <i className="ly-tl__rl" style={{ top: breakAt - 1 }} aria-hidden="true" />
          <i className="ly-tl__rdot" style={{ top: breakAt - 3.5 }} aria-hidden="true" />
        </>
      )}
      {notes.map(n => (
        <p key={`${n.top}-${n.tone}`} className="ly-tl__nt" data-tone={n.tone} style={{ top: n.top }}>
          {n.text}
        </p>
      ))}
    </figure>
  )
}
