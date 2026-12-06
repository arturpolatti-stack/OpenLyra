import type { CalendarEvent, RuleId, Severity } from '@engine/rulesEngine'
import { Chip } from './Chip'
import { ruleChip, severityTone } from '../lib/rules'
import { shortDate, toMinutes } from '../lib/format'

export interface DayTimelineProps {
  date: string
  events: CalendarEvent[]
  /** Events the insight is about. They get the flag bar and the chip. */
  flaggedIds?: string[]
  ruleId?: RuleId
  severity?: Severity
  /** A dashed bridge appears between flagged events closer than this. */
  bridgeUnderMin?: number
}

/**
 * The day as the prototype draws it: times in mono, names in Inter, and the
 * flagged events marked by a bar that grows in, a pulsing chip and, where two
 * of them nearly touch, a dashed bridge naming the gap.
 */
export function DayTimeline({
  date,
  events,
  flaggedIds = [],
  ruleId,
  severity = 'critical',
  bridgeUnderMin = 30,
}: DayTimelineProps) {
  const timed = events.filter(e => !e.isAllDay).sort((a, b) => a.startTime.localeCompare(b.startTime))
  const tone = severityTone(severity)

  return (
    <div className="ly-card">
      <p className="ly-eyebrow" data-tone="muted">
        {shortDate(date)} · {timed.length} {timed.length === 1 ? 'event' : 'events'}
      </p>
      <ol className="ly-tl" data-tone={tone}>
        {timed.map((e, i) => {
          const flag = flaggedIds.includes(e.id)
          const next = timed[i + 1]
          const gap = next ? toMinutes(next.startTime) - toMinutes(e.endTime) : Infinity
          const bridge = flag && next && flaggedIds.includes(next.id) && gap >= 0 && gap < bridgeUnderMin
          return (
            <li key={e.id} className="ly-tl__item">
              <div className="ly-ev" data-flag={flag || undefined} data-pending={e.isPending || undefined}>
                <span className="ly-ev__t">{e.startTime}</span>
                <span className="ly-ev__n">
                  {e.title}
                  {e.location && <span className="ly-ev__loc">{e.location}</span>}
                </span>
                {e.isPending ? (
                  <Chip tone="raised">Not accepted</Chip>
                ) : (
                  flag &&
                  ruleId &&
                  i === timed.findIndex(x => flaggedIds.includes(x.id)) && (
                    <Chip tone={tone} pulse>
                      {ruleChip(ruleId)}
                    </Chip>
                  )
                )}
              </div>
              {bridge && (
                <div className="ly-bridge">
                  <span>{gap} min gap</span>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
