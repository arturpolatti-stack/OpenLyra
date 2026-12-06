import type { CalendarEvent, RuleId } from '@engine/rulesEngine'
import { motion } from 'framer-motion'
import { accentFamily } from '../lib/accent'
import { toMinutes, weekday } from '../lib/format'
import { duration, ease } from '../tokens/tokens'

export interface DayStripProps {
  date: string
  events: CalendarEvent[]
  /** Events the insight points at. They take the rule's accent. */
  highlightIds?: string[]
  ruleId?: RuleId
  /** Visible window, in HH:MM. */
  from?: string
  to?: string
}

/**
 * One day as a horizontal strip. It shows the shape of the day at a glance:
 * where it is packed, where the gaps are and which blocks the insight is about.
 */
export function DayStrip({ date, events, highlightIds = [], ruleId, from = '07:00', to = '22:00' }: DayStripProps) {
  const start = toMinutes(from)
  const span = toMinutes(to) - start
  const pct = (m: number) => `${Math.min(100, Math.max(0, ((m - start) / span) * 100))}%`
  const timed = events.filter(e => !e.isAllDay).sort((a, b) => a.startTime.localeCompare(b.startTime))
  const hours = Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => start + i * 60).filter(m => m % 180 === 0)

  return (
    <figure className="ly-strip" data-family={ruleId ? accentFamily(ruleId) : undefined}>
      <figcaption className="ly-eyebrow">{weekday(date)}</figcaption>
      <ol className="ly-strip__track" aria-label={`${weekday(date)} schedule`}>
        {timed.map((e, i) => {
          const on = highlightIds.includes(e.id)
          return (
            <motion.li
              key={e.id}
              className="ly-strip__block"
              data-on={on || undefined}
              data-pending={e.isPending || undefined}
              style={{ left: pct(toMinutes(e.startTime)), width: `calc(${pct(toMinutes(e.endTime))} - ${pct(toMinutes(e.startTime))})` }}
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: duration.slow, ease: ease.out, delay: i * 0.03 }}
            >
              <span className="ly-visually-hidden">
                {e.startTime}–{e.endTime} {e.title}{e.isPending ? ' (invite not yet accepted)' : ''}{on ? ' (part of this insight)' : ''}
              </span>
            </motion.li>
          )
        })}
      </ol>
      <div className="ly-strip__axis" aria-hidden="true">
        {hours.map(m => (
          <span key={m} style={{ left: pct(m) }}>{String(Math.floor(m / 60)).padStart(2, '0')}</span>
        ))}
      </div>
    </figure>
  )
}
